import test from "node:test"
import assert from "node:assert/strict"
import { BoxGeometry, Mesh, PerspectiveCamera, Vector3 } from "three"
import { OrbitControls } from "three-stdlib"
import { cameraSnapshot, currentView, frameOrtho, makeOrtho, presets, restoreCamera, sizeOrtho } from "../src/components/viewPresets.js"
import { focusMesh } from "../src/components/viewerControls.js"
import { connectViews, fitViews } from "../src/components/compareViews.js"
import { projectAnchor } from "../src/components/annotations.js"

function makeControls() {
  const camera = makeOrtho()
  sizeOrtho(camera, 800, 600)
  const controls = new OrbitControls(camera)
  controls.enableDamping = true
  return controls
}

function project(camera, x, y, z) {
  camera.updateMatrixWorld()
  return new Vector3(x, y, z).project(camera)
}

test("six faces look down the named axes and stay stable through orbit updates", () => {
  const controls = makeControls()
  const directions = {
    Front: [0, 0, 1], Back: [0, 0, -1], Left: [-1, 0, 0],
    Right: [1, 0, 0], Top: [0, 1, 0], Bottom: [0, -1, 0],
  }
  for (const [name, xyz] of Object.entries(directions)) {
    const preset = presets.find(p => p.name === name)
    controls.target.set(1, 2, -1)
    controls.autoRotate = true
    frameOrtho(controls, preset.direction, 1.5)
    for (let i = 0; i < 10; i++) controls.update()
    assert.equal(currentView(controls), name)
    assert.equal(controls.autoRotate, false)
    assert.equal(controls.target.length(), 0)
    assert.ok(controls.object.position.clone().normalize().distanceTo(new Vector3(...xyz)) < 0.00001)
    const up = name === "Top" ? [0, 0, -1] : name === "Bottom" ? [0, 0, 1] : [0, 1, 0]
    assert.ok(project(controls.object, ...up).y > 0.5)
  }
})

test("isometric foreshortening is equal and changing depth preserves apparent length", () => {
  const controls = makeControls()
  const camera = controls.object
  sizeOrtho(camera, 600, 600)
  frameOrtho(controls, presets.find(p => p.name === "Isometric").direction, 1)
  const points = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [2, 1, 1]].map(xyz => project(camera, ...xyz))
  const lengths = points.map(p => Math.hypot(p.x, p.y))
  assert.ok(Math.max(...lengths) - Math.min(...lengths) < 1e-8)
  assert.equal(currentView(controls), "Isometric")
  assert.equal(currentView(new OrbitControls(new PerspectiveCamera())), "Perspective")
})

test("portrait and landscape fit the same model, with labels and focused parts still aligned", () => {
  const controls = makeControls()
  const camera = controls.object
  frameOrtho(controls, presets[0].direction, 1)
  for (const [w, h] of [[320, 720], [1200, 600]]) {
    sizeOrtho(camera, w, h)
    const { x, y } = project(camera, 1, 1, 0)
    assert.ok(x < 1 && y < 1 && Math.max(x, y) > 0.9)
    assert.ok(Math.abs(x * w - y * h) < 1e-8)
  }
  const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2))
  mesh.position.set(1, -2, 0)
  focusMesh(controls, mesh)
  const center = project(camera, 1, -2, 0)
  assert.ok(Math.hypot(center.x, center.y) < 1e-8)
  assert.ok(camera.zoom > 4)
  const anchor = { mesh, triangle: [0, 1, 2], weights: [1, 0, 0] }
  assert.ok(projectAnchor(anchor, camera, null, new Vector3()))
  assert.equal(currentView(controls), "Front")
})

test("linked orthographic comparisons copy zoom and orientation, independent views can diverge", () => {
  const a = makeControls(), b = makeControls()
  const sync = connectViews(a, b, () => {})
  fitViews([a, b], 1.3, presets[3].direction)
  b.object.zoom *= 2
  b.object.updateProjectionMatrix()
  b.dispatchEvent({ type: "change" })
  assert.equal(a.object.zoom, b.object.zoom)
  assert.equal(a.object.projectionMatrix.elements[5], b.object.projectionMatrix.elements[5])
  sync.link(false)
  frameOrtho(a, presets[0].direction, 1)
  assert.equal(currentView(b), "Right")
  sync.link(true)
  assert.equal(currentView(b), "Front")
  sync.disconnect()
})

test("saved camera snapshots restore zoom, target and a free orbit after a preset", () => {
  const a = makeControls(), b = makeControls()
  a.target.set(0.1, 0, 0.2)
  a.object.position.set(2, 3, 4)
  a.object.zoom = 7
  a.update()
  const saved = cameraSnapshot(a)
  restoreCamera(b, saved)
  assert.equal(currentView(b), null)
  assert.ok(a.object.position.distanceTo(b.object.position) < 1e-8)
  assert.ok(a.target.equals(b.target))
  assert.equal(b.object.zoom, 7)
  assert.equal(cameraSnapshot(new OrbitControls(new PerspectiveCamera())).orthoZoom, undefined)
})
