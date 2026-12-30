import test from "node:test"
import assert from "node:assert/strict"
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Plane, Raycaster, Vector3,
} from "three"
import { anchorPosition, labelRect, projectAnchor, screenshotCanvas, surfaceAnchor } from "../src/components/annotations.js"
import { planExplosion } from "../src/components/explodedView.js"
import { measureModel } from "../src/components/modelUpload.js"
import { applyPartVisibility } from "../src/components/viewerControls.js"

function pick(mesh, x = 0.13) {
  mesh.updateWorldMatrix(true, false)
  const ray = new Raycaster(new Vector3(x, 0.17, 4), new Vector3(0, 0, -1))
  return surfaceAnchor(ray.intersectObject(mesh)[0])
}

function checkPosition(anchor, expected) {
  assert.ok(anchorPosition(anchor, new Vector3()).distanceTo(expected) < 1e-6)
}

test("the exact surface point follows geometry and nested transforms", () => {
  const mesh = new Mesh(new BoxGeometry())
  const root = new Group().add(mesh)
  const anchor = pick(mesh)
  const point = new Vector3(0.13, 0.17, 0.5)
  checkPosition(anchor, point)
  mesh.geometry.translate(0, 0.4, 0)
  mesh.rotation.z = 0.3
  root.scale.set(1, 2, 0.5)
  root.position.x = 2
  root.updateMatrixWorld()
  checkPosition(anchor, point.add(new Vector3(0, 0.4, 0)).applyMatrix4(mesh.matrixWorld))
})

test("a pin stays with the picked instance of a shared geometry", () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2)
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(1, 0, 0))
  const anchor = pick(mesh, 1.13)
  assert.equal(anchor.instanceId, 1)
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(2, 0, 0))
  checkPosition(anchor, new Vector3(2.13, 0.17, 0.5))
})

test("exploding and reassembling moves the pin with its own mesh", () => {
  const left = new Mesh(new BoxGeometry()), right = new Mesh(new BoxGeometry())
  left.position.x = -0.5
  right.position.x = 0.5
  const root = new Group().add(left, right)
  const { stats } = measureModel(root)
  const anchor = pick(right)
  const layout = planExplosion(root, stats, "x")
  layout.apply(1)
  checkPosition(anchor, new Vector3(0.13 + stats.radius * 1.25, 0.17, 0.5))
  layout.apply(0)
  checkPosition(anchor, new Vector3(0.13, 0.17, 0.5))
})

test("pins respect hide, isolate, cross-section, parent visibility and camera bounds", () => {
  const mesh = new Mesh(new BoxGeometry()), other = new Mesh(new BoxGeometry())
  const root = new Group().add(mesh, other)
  const anchor = pick(mesh)
  const camera = new PerspectiveCamera()
  camera.position.z = 5
  camera.updateMatrixWorld()
  const visible = plane => projectAnchor(anchor, camera, plane, new Vector3())
  assert.ok(visible())
  for (const parts of [{ hidden: [{ mesh }] }, { hidden: [], isolated: { mesh: other } }]) {
    const restore = applyPartVisibility(root, parts)
    assert.equal(visible(), false)
    restore()
    assert.ok(visible())
  }
  const plane = new Plane(new Vector3(1, 0, 0), -0.2)
  assert.equal(visible(plane), false)
  assert.ok(visible(plane.negate()))
  root.visible = false
  assert.equal(visible(), false)
  root.visible = true
  mesh.position.x = 20
  assert.equal(visible(), false)
  mesh.position.set(0, 0, 10)
  assert.equal(visible(), false)
})

test("labels stay in the viewport below the tool hint and avoid nearby titles", () => {
  const view = { width: 320, height: 300 }
  for (const [x, y] of [[0, 0], [319, 299], [160, 170]]) {
    const a = labelRect(x, y, 100, 30, view, [])
    const b = labelRect(x, y, 100, 30, view, [a])
    for (const box of [a, b]) {
      assert.ok(box.left >= 0 && box.left + box.width <= view.width)
      assert.ok(box.top >= 54 && box.top + box.height <= view.height)
    }
    assert.ok(Math.abs(a.left - b.left) >= 100 || Math.abs(a.top - b.top) >= 30)
  }
})

test("screenshots draw visible labels over the model at native canvas resolution", () => {
  const calls = []
  const result = { getContext: () => ({ drawImage: (...args) => calls.push(args) }) }
  const model = { width: 800, height: 600, ownerDocument: { createElement: () => result } }
  const overlay = { width: 400, height: 300 }
  assert.equal(screenshotCanvas(model, null), model)
  assert.equal(screenshotCanvas(model, overlay), result)
  assert.equal(result.width, 800)
  assert.equal(result.height, 600)
  assert.deepEqual(calls, [[model, 0, 0], [overlay, 0, 0, 800, 600]])
})
