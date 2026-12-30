import { OrthographicCamera, Vector3 } from "three"
import { stopOrbit } from "./viewerControls.js"

// Direction is from the target to the camera. Use Y up, with -Z at the
// top of the screen for Top and +Z for Bottom.
export const presets = [
  ["Front", "+Z", 0, 0, 1], ["Back", "−Z", 0, 0, -1],
  ["Left", "−X", -1, 0, 0], ["Right", "+X", 1, 0, 0],
  ["Top", "+Y", 0, 1, 0], ["Bottom", "−Y", 0, -1, 0],
  ["Isometric", "", 1, 1, 1],
].map(([name, axis, x, y, z]) => ({ name, axis, direction: new Vector3(x, y, z).normalize() }))

export function makeOrtho() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 2000)
  // Keep zoom in model units, independent of the canvas size and pixel ratio.
  camera.manual = true
  return camera
}

export function sizeOrtho(camera, width, height) {
  const aspect = Math.max(width, 1) / Math.max(height, 1)
  camera.right = Math.max(1, aspect)
  camera.left = -camera.right
  camera.top = Math.max(1, 1 / aspect)
  camera.bottom = -camera.top
  camera.updateProjectionMatrix()
}

export function frameOrtho(controls, direction, radius) {
  stopOrbit(controls)
  const camera = controls.object
  controls.target.set(0, 0, 0)
  camera.position.copy(direction).setLength(4)
  camera.zoom = 1 / (radius * 1.08)
  camera.updateProjectionMatrix()
  controls.update()
}

export function currentView(controls) {
  if (!controls) return null
  if (!controls.object.isOrthographicCamera) return "Perspective"
  const direction = controls.object.position.clone().sub(controls.target).normalize()
  // OrbitControls keeps the polar angle just clear of the poles.
  return presets.find(p => p.direction.distanceTo(direction) < 0.00001)?.name ?? null
}

export function cameraSnapshot(controls) {
  const camera = controls.object
  return {
    position: camera.position.toArray(), target: controls.target.toArray(),
    ...(camera.isOrthographicCamera && { orthoZoom: camera.zoom }),
  }
}

export function restoreCamera(controls, saved) {
  stopOrbit(controls)
  const camera = controls.object
  camera.position.fromArray(saved.position)
  controls.target.fromArray(saved.target)
  camera.zoom = saved.orthoZoom ?? 1
  camera.updateProjectionMatrix()
  controls.update()
}
