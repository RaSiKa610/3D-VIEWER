import test from "node:test"
import assert from "node:assert/strict"
import { BoxGeometry, BufferGeometry, Group, Mesh, SkinnedMesh, Vector3 } from "three"
import { planExplosion } from "../src/components/explodedView.js"
import { headphones, headphoneOffset, disposeHeadphones } from "../src/components/headphones.js"
import { measureModel } from "../src/components/modelUpload.js"

function fit(root) {
  const { position, scale, stats } = measureModel(root)
  const frame = new Group()
  const fitted = new Group()
  frame.add(fitted)
  fitted.position.fromArray(position)
  fitted.scale.setScalar(scale)
  fitted.add(root)
  frame.updateMatrixWorld(true)
  return { frame, stats }
}

const world = mesh => mesh.getWorldPosition(new Vector3())
const cube = () => new Mesh(new BoxGeometry())

test("nested meshes move independently in world space and restore manual transforms exactly", () => {
  const parent = cube(), child = cube()
  const link = new Group()
  parent.rotation.z = Math.PI / 3
  parent.scale.set(2, 0.5, 3)
  parent.add(link)
  link.rotation.y = 0.3
  link.add(child)
  child.matrixAutoUpdate = false
  child.matrix.makeTranslation(2, 0, 1)
  const root = new Group().add(parent)
  const { stats } = fit(root)
  const start = [parent.matrix.clone(), child.matrix.clone()]
  const a = world(parent), b = world(child)
  const layout = planExplosion(root, stats, "x")
  layout.apply(0.6)
  const dx = stats.radius * 1.25 * 0.6
  assert.ok(world(parent).distanceTo(a.clone().setX(a.x - dx)) < 1e-10)
  assert.ok(world(child).distanceTo(b.clone().setX(b.x + dx)) < 1e-10)
  const halfway = child.matrix.clone()
  layout.apply(1)
  layout.apply(0.6)
  assert.deepEqual(child.matrix, halfway)
  assert.equal(layout.apply(0), 1)
  assert.deepEqual([parent.matrix, child.matrix], start)
  assert.equal(parent.matrixAutoUpdate, true)
  assert.equal(child.matrixAutoUpdate, false)
})

test("Auto separates coincident plates along their thin axis without modifying shared geometry", () => {
  const geo = new BoxGeometry(3, 0.2, 3)
  const vertices = geo.attributes.position.array.slice()
  const root = new Group().add(new Mesh(geo), new Mesh(geo), new Mesh(geo))
  const { stats } = fit(root)
  for (const axis of ["auto", "x", "y", "z"]) {
    const layout = planExplosion(root, stats, axis)
    layout.apply(1)
    const [a, b, c] = root.children.map(world)
    const dir = axis === "auto" ? "y" : axis
    assert.ok(a[dir] < b[dir] && b[dir] < c[dir])
    assert.equal(c.length(), c[dir])
    layout.apply(0)
    assert.ok(root.children.every(mesh => world(mesh).length() === 0))
  }
  assert.deepEqual(geo.attributes.position.array, vertices)
})

test("Auto moves off-center parts outward and keeps the assembly inside the camera fit", () => {
  const root = new Group().add(cube(), cube())
  root.children[0].position.set(7, 1, 8)
  root.children[1].position.set(8, 2, 8)
  const { stats, frame } = fit(root)
  const [a, b] = root.children
  const original = world(a).distanceTo(world(b))
  const layout = planExplosion(root, stats)
  frame.scale.setScalar(layout.apply(1))
  assert.ok(world(a).distanceTo(world(b)) > original)
  assert.ok(world(a).length() < stats.radius)
  frame.scale.setScalar(layout.apply(0))
  assert.equal(world(a).distanceTo(world(b)), original)
})

test("single, empty and skinned parts cannot trigger an explosion", () => {
  const root = new Group().add(cube(), new Mesh(new BufferGeometry()))
  const { stats } = measureModel(root)
  assert.equal(stats.meshCount, 1)
  assert.equal(planExplosion(root, stats), null)
  const skin = new SkinnedMesh(new BoxGeometry())
  skin.boundingBox = root.children[0].geometry.boundingBox.clone()
  root.add(skin)
  const skinned = measureModel(root).stats
  assert.equal(skinned.hasSkin, true)
  assert.equal(planExplosion(root, skinned), null)
})

test("headphones separate by assembly and stay framed throughout the slider range", t => {
  const root = headphones(0xff7733)
  t.after(() => disposeHeadphones(root))
  const { stats, frame } = fit(root)
  const layout = planExplosion(root, stats, "auto", headphoneOffset)
  const cover = root.getObjectByName("Left cover")
  const driver = root.getObjectByName("Left driver")
  const start = world(cover).distanceTo(world(driver))
  for (const amount of [0.1, 0.6, 1, 0]) {
    frame.scale.setScalar(layout.apply(amount))
    frame.updateMatrixWorld(true)
    root.traverse(mesh => {
      if (!mesh.isMesh) return
      const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
      assert.ok(box.max.max(box.min.negate()).length() <= stats.radius + 1e-9, mesh.name)
    })
    const gap = world(cover).distanceTo(world(driver))
    if (amount) assert.ok(gap > start)
    else assert.equal(gap, start)
  }
})
