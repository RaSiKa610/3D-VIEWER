import { defaultHeight } from "./floorEditing.js"
import { openingOptions } from "./openingOptions.js"
import { leftEdge, rightEdge, wallOpenings } from "./wallOpenings.js"

export function typicalWallHeight(walls) {
  const heights = walls.map(w => (w.height ?? defaultHeight) * 500).sort((a, b) => a - b)
  return heights[Math.floor(heights.length / 2)] ?? 500 * defaultHeight
}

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
    function box(start, end, bottom = 0, top = 1, slot) {
      if (end - start < 1e-9) return
      const middle = (start + end) / 2
      boxes.push({ index, slot, x: x + dx * middle, z: z + dz * middle, y: height * (bottom + top) / 2,
        length: length * (end - start), angle, thickness, height: height * (top - bottom) })
    }
    const list = wallOpenings(wall)
    let at = 0
    for (const opening of list) {
      box(at, leftEdge(opening))
      at = rightEdge(opening)
    }
    box(at, 1)
    list.forEach((opening, slot) => {
      const options = openingOptions(opening)
      const bottom = opening.kind === "window" ? options.sill / 100 : 0
      const top = options.top / 100
      box(leftEdge(opening), rightEdge(opening), top, 1, slot)
      if (bottom) box(leftEdge(opening), rightEdge(opening), 0, bottom, slot)
      openings.push({ index, slot, kind: opening.kind, options, x: x + dx * opening.center,
        z: z + dz * opening.center, angle, width: opening.width * length, thickness,
        bottom: bottom * height, top: top * height, wallHeight: height })
    })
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
