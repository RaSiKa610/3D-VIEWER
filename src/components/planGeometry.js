// Coordinates use fractions of each image axis. Thickness uses the longer side.
export function planGeometry(walls, imageWidth = 1, imageHeight = 1) {
  const size = 500
  const scale = size / Math.max(imageWidth, imageHeight)
  const width = imageWidth * scale
  const depth = imageHeight * scale
  const boxes = []
  for (const wall of walls) {
    const x = wall.x1 * width
    const z = wall.y1 * depth
    const dx = (wall.x2 - wall.x1) * width
    const dz = (wall.y2 - wall.y1) * depth
    const length = Math.hypot(dx, dz)
    if (!(length > 0)) continue
    boxes.push({
      x: x + dx / 2,
      z: z + dz / 2,
      length,
      angle: -Math.atan2(dz, dx),
      thickness: wall.thickness > 0 ? wall.thickness * size : 8,
    })
  }
  return { width, depth, boxes }
}
