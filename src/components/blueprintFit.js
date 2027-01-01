// All floors use the first plan's coordinate system. Keep a single affine
// transform for both the original scan and the editable wall centerlines.
function bounds(walls, width, height) {
  let left = width, top = height, right = 0, bottom = 0
  for (const { x1, y1, x2, y2 } of walls) {
    left = Math.min(left, x1 * width, x2 * width)
    right = Math.max(right, x1 * width, x2 * width)
    top = Math.min(top, y1 * height, y2 * height)
    bottom = Math.max(bottom, y1 * height, y2 * height)
  }
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}

export function referenceFloor(levels, target) {
  for (let i = target - 1; i >= 0; i--) if (levels[i].walls.length) return i
  return levels.findIndex(level => level.walls.length)
}

export function fitBlueprint(plan, scan, reference, { mode, turn = 0, scale = 100, x = 0, y = 0 }) {
  const { imageWidth: w, imageHeight: h } = plan
  const { imageWidth: sw, imageHeight: sh, walls, source } = scan
  const footprint = bounds(walls, sw, sh)
  const ref = reference.length && bounds(reference, w, h)
  const match = mode === "walls" && ref.w > 0 && ref.h > 0 && footprint.w > 0 && footprint.h > 0
  const from = match ? footprint : { x: sw / 2, y: sh / 2, w: sw, h: sh }
  const to = match ? ref : { x: w / 2, y: h / 2, w, h }
  const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]
  const ratio = Math.min(to.w / (sin ? from.h : from.w), to.h / (sin ? from.w : from.h)) * scale / 100
  const a = cos * ratio, b = sin * ratio
  const tx = to.x + x * w / 100 - a * from.x + b * from.y
  const ty = to.y + y * h / 100 - b * from.x - a * from.y
  const transform = "matrix(" + [a, b, -b, a, tx, ty].join(" ") + ")"
  const blueprint = { source, transform, width: sw, height: sh }
  const thicknessRatio = Math.max(sw, sh) * ratio / Math.max(w, h)
  let outside = false
  function unit(n) {
    if (n < -1e-8 || n > 1 + 1e-8) { outside = true; return n }
    return Math.min(1, Math.max(0, n))
  }
  const mapped = walls.map(({ x1, y1, x2, y2, thickness }) => {
    const weight = thickness * thicknessRatio
    if (weight < 1e-6 || weight > 1) outside = true
    return {
      x1: unit((a * x1 * sw - b * y1 * sh + tx) / w),
      y1: unit((b * x1 * sw + a * y1 * sh + ty) / h),
      x2: unit((a * x2 * sw - b * y2 * sh + tx) / w),
      y2: unit((b * x2 * sw + a * y2 * sh + ty) / h),
      thickness: weight,
    }
  })
  return { walls: mapped, blueprint, outside, match }
}
