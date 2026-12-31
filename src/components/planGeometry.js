import { defaultHeight } from "./floorEditing.js"

// Endpoints are fractions of each image axis. Thickness and height use
// the longer side so the proportions stay consistent on rectangular plans.
export function planGeometry(walls, imageWidth = 1, imageHeight = 1) {
  const size = 500
  const scale = size / Math.max(imageWidth, imageHeight)
  const width = imageWidth * scale
  const depth = imageHeight * scale
  const boxes = []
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
    box(left, right, 0.8, 1)
    if (opening.kind === "window") box(left, right, 0, 0.35)
  })
  return { width, depth, boxes }
}
