import { roomAt } from "./planFinishes.js"

// Reserve space for the view switch and Done button. The top camera and
// pointer use the same scale in CSS pixels, independent of device pixel ratio.
export function placementFrame(width, height, plan) {
  const space = Math.min(height * 0.2, 72)
  const scale = Math.min(width * 0.94 / plan.width, (height - 2 * space) / plan.depth)
  const w = plan.width * scale, h = plan.depth * scale
  return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h, scale }
}

export function frameCeiling(camera, width, height, plan) {
  const { scale } = placementFrame(width, height, plan)
  const x = width / (2 * scale), z = height / (2 * scale)
  Object.assign(camera, { left: -x, right: x, top: z, bottom: -z })
  camera.position.set(plan.width / 2, 1000, plan.depth / 2)
  camera.up.set(0, 0, -1)
  camera.lookAt(plan.width / 2, 0, plan.depth / 2)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function placementPoint(clientX, clientY, rect, plan) {
  const frame = placementFrame(rect.width, rect.height, plan)
  const x = (clientX - rect.left - frame.left) / frame.width
  const y = (clientY - rect.top - frame.top) / frame.height
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null
  return { x, y }
}

export function placementError(point, { plan, walls, lighting, moving, ceiling, materials, kind, snap }) {
  if (!point) return "Choose a spot inside the drawing."
  const { imageWidth, imageHeight } = plan
  const x = point.x * imageWidth, y = point.y * imageHeight
  if (materials.enclosed && roomAt(materials.rooms, x, y) === -1) return "Choose a spot inside a room."
  const size = Math.max(imageWidth, imageHeight)
  const radius = (snap?.height ?? ceiling) * (kind === "strip" ? 0.28 : kind === "chandelier" ? 0.16 : 0.075) * size / 500
  for (const [index,wall] of walls.entries()) {
    if (index === snap?.mount.wall) continue
    const dx = (wall.x2 - wall.x1) * imageWidth, dy = (wall.y2 - wall.y1) * imageHeight
    const a = x - wall.x1 * imageWidth, b = y - wall.y1 * imageHeight
    const length = dx * dx + dy * dy
    if (!length) continue
    const t = Math.min(1, Math.max(0, (a * dx + b * dy) / length))
    if (Math.hypot(a - t * dx, b - t * dy) < radius + (wall.thickness || 0.016) * size / 2) {
      return "Move a little farther from the wall."
    }
  }
  if (lighting.lights.some((light, i) => i !== moving && light.kind !== "lamp" && !light.blocked &&
      Math.hypot(x - light.x * imageWidth, y - light.y * imageHeight) < radius +
        (light.height ?? ceiling) * (light.kind === "strip" ? 0.28 : light.kind === "chandelier" ? 0.16 : 0.075) * size / 500)) {
    return "There’s already a light here. Choose a clear spot."
  }
  return ""
}
