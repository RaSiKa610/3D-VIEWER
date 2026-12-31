import { Matrix4, Vector3 } from "three"
import { paintBackdrop } from "./lighting.js"

// Store a location on the hit triangle, independent of the camera and model fit.
// The weights let a pin follow a moving or deforming surface without raycasting
// the entire model on every frame.
export function surfaceAnchor({ object, face, barycoord, instanceId }) {
  return {
    mesh: object, instanceId,
    triangle: [face.a, face.b, face.c],
    weights: barycoord.toArray(),
  }
}

const vertex = new Vector3()
const instance = new Matrix4()

export function anchorPosition({ mesh, triangle, weights, instanceId }, target) {
  mesh.updateWorldMatrix(true, false)
  target.set(0, 0, 0)
  for (let i = 0; i < 3; i++) {
    target.addScaledVector(mesh.getVertexPosition(triangle[i], vertex), weights[i])
  }
  if (mesh.isInstancedMesh) {
    mesh.getMatrixAt(instanceId, instance)
    target.applyMatrix4(instance)
  }
  return target.applyMatrix4(mesh.matrixWorld)
}

export function projectAnchor(anchor, camera, plane, target) {
  if (!anchor.mesh.layers.test(camera.layers)) return false
  for (let node = anchor.mesh; node; node = node.parent) {
    if (!node.visible) return false
  }
  anchorPosition(anchor, target)
  if (plane && plane.distanceToPoint(target) < -1e-7) return false
  target.project(camera)
  return Math.max(Math.abs(target.x), Math.abs(target.y), Math.abs(target.z)) <= 1
}

// Prefer the outside of the model. Try nearby rows and the other side before
// allowing overlap, keeping labels inside the viewport even near its edges.
export function labelRect(x, y, width, height, view, placed) {
  const clamp = (n, max, min = 6) => Math.max(min, Math.min(n, max - 6))
  const header = view.height > 170 ? 54 : 6
  const sides = [x + 30, x - width - 30]
  if (x < view.width / 2) sides.reverse()
  let best, lowest = Infinity
  for (const side of sides) {
    const left = Math.round(clamp(side, view.width - width))
    for (const row of [-1, 1, -2, 2, 0, -3, 3]) {
      const top = Math.round(clamp(y - height / 2 + row * (height + 5), view.height - height, header))
      const rect = { left, top, width, height }
      const coversPin = x > left - 8 && x < left + width + 8 && y > top - 8 && y < top + height + 8
      let penalty = coversPin ? 2 : 0
      for (const box of placed) {
        if (left < box.left + box.width + 4 && left + width + 4 > box.left &&
            top < box.top + box.height + 4 && top + height + 4 > box.top) penalty++
      }
      if (penalty === 0) return rect
      if (penalty < lowest) {
        best = rect
        lowest = penalty
      }
    }
  }
  return best
}

export function screenshotCanvas(model, overlay, measurement, lighting) {
  const backdrop = lighting && lighting.background !== "transparent"
  if (!overlay && !measurement && !backdrop) return model
  const result = model.ownerDocument.createElement("canvas")
  result.width = model.width
  result.height = model.height
  const context = result.getContext("2d")
  if (backdrop) paintBackdrop(context, model.width, model.height, lighting)
  context.drawImage(model, 0, 0)
  if (overlay) context.drawImage(overlay, 0, 0, model.width, model.height)
  if (measurement) {
    const scale = model.width / (model.clientWidth || model.width)
    context.scale(scale, scale)
    const width = Math.min(model.width / scale - 24, 480)
    context.fillStyle = "#141517ed"
    context.fillRect(12, 12, width, 56)
    context.fillStyle = "#ff9763"
    context.font = "bold 15px Arial"
    context.fillText(measurement.label, 24, 35, width - 24)
    context.fillStyle = "white"
    context.font = "13px Arial"
    context.fillText(measurement.scope, 24, 55, width - 24)
  }
  return result
}
