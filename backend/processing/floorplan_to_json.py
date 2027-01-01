"""Extract normalized walls and a preview from a floor plan."""
import base64
import json
import sys
from pathlib import Path

import cv2
import numpy as np


def ink_mask(image):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    if np.median(gray) > 128:
        # Ignore bright coloured labels on white drawings.
        gray[(image[:, :, 2].astype(np.int16) - image[:, :, 1] > 100) & (gray > 60)] = 255
    else:
        gray = 255 - gray
    # Keep architectural ink, suppress light furniture, annotations and scans.
    threshold, _ = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    mask = cv2.inRange(gray, 0, min(205, max(178, int(threshold) + 20)))

    # A solid banner along an image boundary is usually a caption, not a wall.
    for view in (mask, mask.T):
        solid = np.mean(view > 0, axis=1) > 0.78
        for side, flags in ((view, solid), (view[::-1], solid[::-1])):
            count = int(np.argmax(~flags))
            if view.shape[0] * 0.035 < count < view.shape[0] * 0.25:
                side[:count] = 0
    return mask, gray


def hatch_mask(ink):
    # Repeated diagonal strokes often indicate a cut through a masonry wall.
    # Require a wide, continuous region so isolated door swings don't get filled.
    diag = np.eye(5, dtype=np.uint8)
    strokes = (cv2.morphologyEx(ink, cv2.MORPH_OPEN, diag) |
               cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.fliplr(diag)))
    filled = cv2.morphologyEx(strokes, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8),
                              borderType=cv2.BORDER_CONSTANT, borderValue=0)
    filled = cv2.morphologyEx(filled, cv2.MORPH_OPEN, np.ones((13, 13), np.uint8))
    # Solid walls should stay on the ordinary (finer) path.
    density = cv2.blur(ink, (13, 13))
    filled[density > 155] = 0
    return cv2.morphologyEx(filled, cv2.MORPH_OPEN, np.ones((13, 13), np.uint8))


def runs(mask, minimum, gap):
    # A run represents the whole ink band rather than either Canny edge.
    line = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((1, gap), np.uint8),
                            borderType=cv2.BORDER_CONSTANT, borderValue=0)
    line = cv2.morphologyEx(line, cv2.MORPH_OPEN, np.ones((1, minimum), np.uint8),
                            borderType=cv2.BORDER_CONSTANT, borderValue=0)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(line, connectivity=4)
    for index, (x, y, width, height, _) in enumerate(stats[1:].tolist(), start=1):
        if width < max(minimum, 2 * height) or height > min(mask.shape) * 0.10:
            continue
        region = labels[y:y+height, x:x+width] == index
        # Estimate the band using its long rows so a junction doesn't shift it.
        support = region.sum(axis=1)
        rows = np.where(support >= 0.55 * max(support))[0]
        core = region[rows].sum(axis=0)
        cols = np.where(core >= len(rows) * 0.5)[0]
        if len(cols) < minimum:
            continue
        center = y + (int(rows[0]) + int(rows[-1])) / 2
        # Preserve changes of weight along a shared axis (e.g. an interior
        # partition continuing as an exterior wall). Ignore short junctions.
        widths = region.sum(axis=0)
        split = np.flatnonzero(np.abs(np.diff(widths)) >= max(3, len(rows) * 0.7)) + 1
        for at in split:
            if min(at, width - at) < 2 * minimum:
                continue
            left, right = (int(np.median(part)) for part in (widths[:at], widths[at:]))
            if min(left, right) >= 2 and max(left, right) >= min(left, right) * 1.7:
                yield x, x + int(at), center, left
                yield x + int(at), x + width - 1, center, right
                break
        else:
            yield x, x + width - 1, center, len(rows)


def diagonal_runs(mask, walls, minimum):
    """Recover solid slanted strokes left over after removing axis-aligned bands."""
    residual = mask.copy()
    for x, y, u, v, thickness in walls:
        cv2.line(residual, (round(x), round(y)), (round(u), round(v)), 0, thickness + 2)
    contours = cv2.findContours(residual, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
    for contour in contours:
        if cv2.arcLength(contour, True) < 2 * minimum:
            continue
        rect = cv2.minAreaRect(contour)
        length, width = sorted(rect[1], reverse=True)
        if length < max(minimum, width * 4) or width < 1.5:
            continue
        if cv2.contourArea(contour) < 0.65 * length * width:
            continue
        points = cv2.boxPoints(rect)
        vectors = points[1:3] - points[:2]
        delta = max(vectors, key=np.linalg.norm) / 2
        if min(abs(delta)) < length * 0.025:
            continue
        mid = np.array(rect[0])
        yield (*map(float, mid - delta), *map(float, mid + delta), round(width))


def axis_runs(mask, minimum, gap, gray=None):
    for vertical, view in enumerate((mask, mask.T)):
        for start, end, axis, thickness in runs(view, minimum, gap):
            if thickness == 1 and gray is not None:
                color = gray.T if vertical else gray
                dark = color[int(axis), start:end+1]
                if axis in (0, view.shape[0] - 1):
                    continue
                if np.median(dark) > 148 and end - start < 0.30 * min(view.shape):
                    continue
            if vertical:
                yield axis, start, axis, end, thickness
            else:
                yield start, axis, end, axis, thickness


def dominant_angle(mask):
    """Estimate a common rotation using long lines, never count them as walls."""
    short = min(mask.shape)
    lines = cv2.HoughLinesP(cv2.Canny(mask, 50, 150), 1, np.pi / 360,
                            threshold=max(20, short // 10),
                            minLineLength=max(25, short // 5), maxLineGap=3)
    if lines is None or not lines.size:
        return 0
    # OpenCV 4 and 5 return arrays with different numbers of dimensions.
    x, y, u, v = lines.reshape(-1, 4).T
    angles = (np.degrees(np.arctan2(v - y, u - x)) + 45) % 90 - 45
    lengths = np.hypot(v - y, u - x)
    bins = np.rint(angles).astype(int) % 90
    peak = np.argmax(np.bincount(bins, weights=lengths))
    offsets = (angles - peak + 45) % 90 - 45
    group = np.abs(offsets) < 2
    if group.sum() < 3 or lengths[group].sum() < lengths.sum() * 0.55:
        return 0
    return (peak + np.median(offsets[group]) + 45) % 90 - 45


def detect(image):
    mask, gray = ink_mask(image)
    angle = dominant_angle(mask)
    if abs(angle) < 0.45:
        return straight_walls(mask, gray)

    # Align scans on an expanded canvas, then return coordinates in source space.
    h, w = mask.shape
    transform = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1)
    extent = np.ceil(np.abs(transform[:, :2]) @ [w, h]).astype(int)
    transform[:, 2] += (extent - [w, h]) / 2
    size = tuple(map(int, extent))
    aligned = cv2.warpAffine(mask, transform, size, flags=cv2.INTER_NEAREST)
    colors = cv2.warpAffine(gray, transform, size, borderValue=255)
    inverse = cv2.invertAffineTransform(transform)
    walls = []
    for x, y, u, v, t in straight_walls(aligned, colors):
        ends = np.array([[x, y, 1], [u, v, 1]]) @ inverse.T
        walls.append((*ends.ravel().tolist(), t))
    return walls


def straight_walls(mask, gray):
    short = min(mask.shape)
    # The opening kernel must exceed the stroke width or a thick rectangle
    # survives as one connected blob in both directions.
    distance = cv2.distanceTransform(mask, cv2.DIST_L2, 3)
    ink = distance[mask > 0]
    stroke = np.percentile(ink, 90) * 2 if ink.size else 0
    minimum = max(13, round(short * 0.027), round(min(stroke * 1.45, short * 0.1))) | 1
    gap = max(3, round(short * 0.003)) | 1
    walls = []
    hatch = hatch_mask(mask)
    if cv2.countNonZero(hatch) > mask.size * 0.01:
        walls = list(axis_runs(hatch, max(65, minimum), 3))
        for x, y, u, v, thickness in walls:
            dx = thickness / 2 + 2 if x == u else 0
            dy = thickness / 2 if y == v else 0
            cv2.rectangle(mask, (round(x - dx), round(y - dy)),
                          (round(u + dx), round(v + dy)), 0, -1)

    # Infer wall weight from the long strokes in this drawing, not from text.
    candidates = list(axis_runs(mask, minimum, gap, gray))
    thick = [t for x, y, u, v, t in candidates if max(u-x, v-y) > short * .14]
    cutoff = max(1, np.percentile(thick, 80) * 0.4) if thick else 1
    hatched = bool(walls)
    for x, y, u, v, t in candidates:
        length = max(u-x, v-y)
        if hatched and length < minimum * 2.3 and t < cutoff * 2:
            continue
        thin_partition = length >= short * .28 or (t == 1 and length >= short * .07)
        if t >= cutoff or (not hatched and thin_partition):
            walls.append((x, y, u, v, t))
    walls += list(diagonal_runs(mask, walls, max(25, short * 0.09)))
    if len(walls) > 1500:
        raise ValueError("Too many marks. Crop the image to a single plan.")
    return walls


def extract(image, preview=True):
    height, width = image.shape[:2]
    if min(width, height) < 32:
        raise ValueError("Use a larger, clearer floor plan.")
    if max(width, height) > 1800:
        scale = 1800 / max(width, height)
        image = cv2.resize(image, (max(1, round(width * scale)), max(1, round(height * scale))),
                           interpolation=cv2.INTER_AREA)
    h, w = image.shape[:2]
    walls = detect(image)
    if not walls:
        raise ValueError("No walls detected. Use a clear, high-contrast floor plan.")

    # Draw the accepted geometry over a pale source so missed walls are visible.
    overlay = cv2.addWeighted(image, 0.35, np.full_like(image, 255), 0.65, 0) if preview else None
    segments = []
    for x, y, u, v, thickness in walls:
        x, u = (min(w - 1, max(0, i)) for i in (x, u))
        y, v = (min(h - 1, max(0, i)) for i in (y, v))
        if preview:
            cv2.line(overlay, (round(x), round(y)), (round(u), round(v)),
                     (150, 75, 25), max(1, thickness - 1))
        segments.append({
            "x1": x / w, "y1": y / h, "x2": u / w, "y2": v / h,
            "thickness": thickness / max(w, h),
        })
    return {"walls": segments, "imageWidth": width, "imageHeight": height}, overlay


def main():
    # The server pipes the image through stdin. Keep file mode for local CLI use.
    walls_only = sys.argv[1:] == ["--walls-only"]
    source = Path(sys.argv[1]) if len(sys.argv) > 1 and not walls_only else None
    data = source.read_bytes() if source else sys.stdin.buffer.read()
    try:
        image = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    except cv2.error as error:
        raise ValueError("Invalid image or image too large. Try a smaller PNG or JPEG.") from error
    if image is None:
        raise ValueError("Could not decode the image. Try a PNG or JPEG.")
    if image.dtype == np.uint16:
        image = (image / 257).astype(np.uint8)
    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    elif image.shape[2] == 4:
        alpha = image[:, :, 3:] / 255.0
        image = (image[:, :, :3] * alpha + 255 * (1 - alpha)).astype(np.uint8)
    result, overlay = extract(image, preview=not walls_only)
    if walls_only:
        print(json.dumps(result))
        return
    ok, png = cv2.imencode(".png", overlay)
    if not ok:
        raise ValueError("Could not create the preview.")
    if source is None:
        result["previewPng"] = base64.b64encode(png).decode("ascii")
        print(json.dumps(result))
        return
    name = Path(sys.argv[2]).name if len(sys.argv) > 2 else source.stem
    path = source.with_name(name + "_mask.png")
    png.tofile(path)
    print(json.dumps({**result, "maskFile": path.name}))


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        print(json.dumps({"error": str(error)}))
