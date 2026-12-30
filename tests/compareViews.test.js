import test from "node:test"
import assert from "node:assert/strict"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Texture, Vector3 } from "three"
import { disposeUpload } from "../src/components/modelUpload.js"
import { OrbitControls } from "three-stdlib"
import { connectViews, drawViews, fitViews, triangleDifference } from "../src/components/compareViews.js"
import { fitDistance } from "../src/components/viewerControls.js"

function orbit(aspect = 1) {
  const camera = new PerspectiveCamera(60, aspect)
  camera.position.set(1, 2, 3)
  return new OrbitControls(camera)
}

function matches(a, b) {
  assert.ok(a.object.position.distanceTo(b.object.position) < 1e-8)
  assert.ok(a.target.distanceTo(b.target) < 1e-8)
}

test("pan, zoom and rotation sync both ways without recursion and stop on exit", () => {
  const a = orbit(), b = orbit()
  let changes = 0
  const sync = connectViews(a, b, () => changes++)
  a.target.set(0.2, 0.3, 0)
  a.object.position.set(4, -1, 2)
  a.update()
  matches(a, b)
  assert.equal(changes, 1)
  b.object.position.multiplyScalar(0.5)
  b.update()
  matches(a, b)
  assert.equal(changes, 2)
  sync.link(false)
  const saved = b.object.position.clone()
  a.object.position.x += 1
  a.update()
  assert.deepEqual(b.object.position, saved)
  sync.link(true)
  matches(a, b)
  sync.disconnect()
  const last = a.object.position.clone()
  b.object.position.y -= 2
  b.update()
  assert.deepEqual(a.object.position, last)
})

test("reset fits the larger model to the narrower pane and retains the starting direction", () => {
  const a = orbit(2), b = orbit(0.5)
  const direction = new Vector3(1, 0, 1).normalize()
  a.target.set(1, 1, 1)
  fitViews([a, b], 1.4, direction)
  matches(a, b)
  assert.ok(Math.abs(a.object.position.length() - fitDistance(b.object, 1.4)) < 1e-8)
  assert.ok(a.object.position.clone().normalize().distanceTo(direction) < 1e-8)
  assert.equal(a.target.length(), 0)
})

test("a single renderer clips each scene to its own pane and restores full resolution", () => {
  const calls = []
  const gl = {
    domElement: { width: 1600, height: 1200 }, getPixelRatio: () => 2,
    clear() {}, setScissorTest: enabled => calls.push(enabled),
    setViewport: (...args) => calls.push(args), setScissor: (...args) => calls.push(args),
    render: (scene, camera) => calls.push(scene + camera),
  }
  const pane = { x: 0, y: 40, width: 400, height: 520, camera: 1 }
  const views = [pane, { ...pane, x: 400, camera: 2 }]
  drawViews(gl, views, ["A", "B"])
  assert.deepEqual(calls, [true, [0, 40, 400, 520], [0, 40, 400, 520], "A1",
    [400, 40, 400, 520], [400, 40, 400, 520], "B2", false, [0, 0, 800, 600]])
  gl.render = () => { throw new Error("render failed") }
  assert.throws(() => drawViews(gl, views, ["A", null]), /render failed/)
  assert.deepEqual(calls.slice(-2), [false, [0, 0, 800, 600]])
})

test("triangle differences are relative to A and work for zero counts", () => {
  const delta = (a, b) => triangleDifference({ triangleCount: a }, { triangleCount: b })
  assert.equal(delta(0, 1), "1 more triangle than A")
  assert.equal(delta(20, 10), "10 fewer triangles than A")
  assert.equal(delta(5, 5), "Same triangle count")
})

test("removing B releases shared GPU resources once and leaves A alone", () => {
  const a = new Mesh(new BoxGeometry())
  const map = new Texture()
  const material = new MeshBasicMaterial({ map })
  const geometry = new BoxGeometry()
  const b = new Group().add(new Mesh(geometry, material), new Mesh(geometry, [material, material]))
  const disposed = []
  for (const item of [map, material, geometry, a.geometry, a.material]) {
    item.addEventListener("dispose", () => disposed.push(item))
  }
  disposeUpload(b)
  assert.deepEqual(disposed, [geometry, material, map])
})
