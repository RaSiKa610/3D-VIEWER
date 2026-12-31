import { defaultHeight } from "./floorEditing.js"
import { openingOptions } from "./openingOptions.js"

// Endpoints are fractions of each image axis. Thickness and height use
// the longer side so the proportions stay consistent on rectangular plans.
export function planGeometry(walls, imageWidth = 1, imageHeight = 1) {
  const size = 500
  const scale = size / Math.max(imageWidth, imageHeight)
  const width = imageWidth * scale
  const depth = imageHeight * scale
  const boxes = []
  const openings = []
  walls.forEach((wall, index) => {
    const x = wall.x1 * width
    const z = wall.y1 * depth
    const dx = (wall.x2 - wall.x1) * width
    const dz = (wall.y2 - wall.y1) * depth
    const length = Math.hypot(dx, dz)
    if (!(length > 0)) return
    const angle = -Math.atan2(dz, dx)
    const thickness = wall.thickness > 0 ? wall.thickness * size : 8
    const height = (wall.height ?? defaultHeight) * size
    function box(start, end, bottom = 0, top = 1) {
      if (end <= start) return
      const middle = (start + end) / 2
      boxes.push({ index, x: x + dx * middle, z: z + dz * middle, y: height * (bottom + top) / 2,
        length: length * (end - start), angle, thickness, height: height * (top - bottom) })
    }
    if (!wall.opening) return box(0, 1)
    const opening = wall.opening
    const left = opening.center - opening.width / 2
    const right = opening.center + opening.width / 2
    box(0, left)
    box(right, 1)
    const options = openingOptions(opening)
    const bottom = opening.kind === "window" ? options.sill / 100 : 0
    const top = options.top / 100
    box(left, right, top, 1)
    if (bottom) box(left, right, 0, bottom)
    openings.push({ index, kind: opening.kind, options, x: x + dx * opening.center,
      z: z + dz * opening.center, angle, width: opening.width * length, thickness,
      bottom: bottom * height, top: top * height, wallHeight: height })
  })
  return { width, depth, boxes, openings }
}

// A centered cutaway for close inspection. Preserve the real opening span,
// wall depth, sill and lintel without rendering the rest of the building.
export function openingPreview(opening, x, z) {
  const { index, width, bottom, top, wallHeight, thickness } = opening
  const margin = Math.max(width * 0.12, wallHeight * 0.14)
  const box = (offset, y, length, height) => ({ index, x: x + offset, z, angle: 0, thickness, y, length, height })
  const boxes = [-1, 1].map(sign =>
    box(sign * (width + margin) / 2, wallHeight / 2, margin, wallHeight))
  boxes.push(box(0, (top + wallHeight) / 2, width, wallHeight - top))
  if (bottom > 0) boxes.push(box(0, bottom / 2, width, bottom))
  // Allow for the full swing so the camera stays still as the door opens.
  const span = Math.hypot(width + 2 * margin, wallHeight, thickness) / 2
  const swing = opening.kind === "door" ? Math.hypot(width / 2, wallHeight / 2, width + thickness / 2) : 0
  return { boxes, openings: [{ ...opening, x, z, angle: 0 }], radius: Math.max(span, swing) }
}
