import { Vector3 } from "three"
import { paintBackdrop } from "./lighting.js"
import { fitDistance } from "./viewerControls.js"
import { sizeOrtho } from "./viewPresets.js"

export const fps = 24
export const turnFrames = seconds => Math.round(seconds * fps)
export const degreesPerSecond = frames => 360 * fps / frames

// End one frame before the initial pose so looped playback never holds it twice.
export function frameAt(index, count, clockwise) {
  const time = i => Math.round(i * 1e6 / fps)
  return {
    angle: (clockwise ? -1 : 1) * 2 * Math.PI * index / count,
    timestamp: time(index), duration: time(index + 1) - time(index),
  }
}

export function turnCamera(source, radius, width, height) {
  // Keep the viewing angle but frame the full rotation, even after a part zoom.
  const camera = source.clone()
  const direction = camera.getWorldDirection(new Vector3()).negate()
  if (camera.isOrthographicCamera) {
    camera.zoom = 1 / (radius * 1.08)
    sizeOrtho(camera, width, height)
    camera.position.copy(direction).multiplyScalar(4)
  } else {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    camera.position.copy(direction).multiplyScalar(fitDistance(camera, radius))
  }
  return camera
}

// Use the existing renderer, materials and lighting. Only the centered model
// and its cut plane turn. The floor, camera, world lights and backdrop stay put.
export function renderTurn({ group, plane, scene, gl }, camera, angle) {
  const rotation = group.quaternion.clone()
  const normal = plane?.normal.clone()
  try {
    group.rotation.y = angle
    if (plane) plane.normal.applyQuaternion(group.quaternion)
    gl.render(scene, camera)
  } finally {
    group.quaternion.copy(rotation)
    if (plane) plane.normal.copy(normal)
  }
}

export async function withTurntable(rig, canvas, lighting, encode) {
  const { get, radius } = rig
  const { width, height } = canvas
  const { camera: source, gl, scene } = get()
  const environment = scene.environment
  if (!environment) throw new Error("Lighting is still loading. Try again in a moment.")
  const camera = turnCamera(source, radius, width, height)
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("Video canvas unavailable. Try reopening the viewer.")
  const backdrop = lighting.background === "transparent" ? { background: "solid", top: "#000000" } : lighting
  const stage = { ...rig, gl, scene }
  try {
    gl.setDrawingBufferSize(width, height, 1)
    return await encode(angle => {
      if (gl.getContext().isContextLost()) throw new Error("WebGL lost connection. Reopen the viewer.")
      if (gl.domElement.width !== width || gl.domElement.height !== height || scene.environment !== environment) {
        throw new Error("The viewer changed during export. Keep the window size fixed and try again.")
      }
      renderTurn(stage, camera, angle)
      paintBackdrop(context, width, height, backdrop)
      context.drawImage(gl.domElement, 0, 0)
    })
  } finally {
    const { size, viewport, invalidate } = get()
    gl.setDrawingBufferSize(size.width, size.height, viewport.dpr)
    invalidate()
  }
}
