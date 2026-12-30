import test from "node:test"
import assert from "node:assert/strict"
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Plane, Raycaster, Vector3,
} from "three"
import { OrbitControls } from "three-stdlib"
import { applyPartVisibility, focusMesh } from "../src/components/viewerControls.js"
import { attachSection } from "../src/components/crossSection.js"
import { measureModel } from "../src/components/modelUpload.js"
import { planExplosion } from "../src/components/explodedView.js"

const camera = new PerspectiveCamera(60, 1, 0.01, 100)
const visible = mesh => mesh.layers.test(camera.layers)
const ray = new Raycaster(new Vector3(0.1, 0.2, 5), new Vector3(0, 0, -1))

test("hiding a parent lets a ray reach the nested mesh, preserving shared assets and layers", () => {
  const parent = new Mesh(new BoxGeometry())
  const child = new Mesh(parent.geometry, parent.material)
  parent.name = child.name = "Panel"
  parent.layers.enable(7)
  const original = parent.layers.mask
  child.position.z = -2
  parent.add(child)
  parent.updateMatrixWorld()
  assert.equal(ray.intersectObject(parent)[0].object, parent)
  const restore = applyPartVisibility(parent, { hidden: [{ mesh: parent }] })
  assert.ok(!visible(parent) && visible(child))
  assert.equal(ray.intersectObject(parent)[0].object, child)
  assert.equal(parent.material, child.material)
  assert.equal(parent.geometry, child.geometry)
  restore()
  assert.equal(parent.layers.mask, original)
  assert.equal(ray.intersectObject(parent)[0].object, parent)
})

test("exit isolation restores earlier hides, undo restores one, and show all restores original masks", () => {
  const meshes = Array.from({ length: 4 }, () => new Mesh(new BoxGeometry()))
  const root = new Group().add(...meshes)
  const hidden = meshes.slice(0, 2).map(mesh => ({ mesh }))
  const states = [
    [{ hidden }, [false, false, true, true]],
    [{ hidden, isolated: { mesh: meshes[2] } }, [false, false, true, false]],
    [{ hidden }, [false, false, true, true]],
    [{ hidden: hidden.slice(0, -1) }, [false, true, true, true]],
    [{ hidden: [] }, [true, true, true, true]],
  ]
  for (const [parts, expected] of states) {
    const restore = applyPartVisibility(root, parts)
    assert.deepEqual(meshes.map(visible), expected)
    restore?.()
    assert.ok(meshes.every(visible))
  }
})

test("clipping, hiding and measurements agree on the next visible surface", () => {
  const front = new Mesh(new BoxGeometry(2, 2, 2))
  const back = new Mesh(new BoxGeometry())
  back.position.z = -3
  const root = new Group().add(front, back)
  root.updateMatrixWorld()
  const cut = attachSection(root, {}, new Plane(new Vector3(0, 0, -1), 0))
  assert.equal(ray.intersectObject(root)[0].point.z, -1)
  const restore = applyPartVisibility(root, { hidden: [{ mesh: front }] })
  assert.equal(ray.intersectObject(root)[0].point.z, -2.5)
  cut()
  assert.equal(ray.intersectObject(root)[0].object, back)
  restore()
  assert.equal(ray.intersectObject(root)[0].point.z, 1)
})

test("isolating an exploded part preserves layout and reassembly", () => {
  const a = new Mesh(new BoxGeometry()), b = new Mesh(new BoxGeometry())
  const root = new Group().add(a, b)
  const { stats } = measureModel(root)
  const layout = planExplosion(root, stats, "x")
  layout.apply(0.6)
  const offset = b.matrix.clone()
  const restore = applyPartVisibility(root, { hidden: [], isolated: { mesh: b } })
  assert.ok(!visible(a) && visible(b))
  assert.deepEqual(b.matrix, offset)
  layout.apply(0)
  assert.ok(!visible(a) && visible(b))
  restore()
  assert.ok(visible(a) && visible(b))
  assert.deepEqual(b.matrix, new Matrix4())
})

test("focus ignores nested children and respects instance transforms", () => {
  const controls = new OrbitControls(camera.clone())
  controls.object.position.set(0, 0, 5)
  const part = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2)
  part.position.x = 2
  part.setMatrixAt(0, new Matrix4().makeTranslation(0, 1, 0))
  part.setMatrixAt(1, new Matrix4().makeTranslation(0, 3, 0))
  const child = new Mesh(new BoxGeometry())
  child.position.x = 50
  part.add(child)
  const restore = applyPartVisibility(part, { hidden: [], isolated: { mesh: part } })
  focusMesh(controls, part)
  assert.ok(controls.target.equals(new Vector3(2, 2, 0)))
  assert.ok(controls.object.position.distanceTo(controls.target) < 5)
  restore()
})
