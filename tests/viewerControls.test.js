import { test } from "node:test"
import assert from "node:assert/strict"
import {
  AnimationClip, AnimationMixer, BoxGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NumberKeyframeTrack, PerspectiveCamera, Vector3,
} from "three"
import { OrbitControls } from "three-stdlib"
import { measureModel, setWireframe } from "../src/components/modelUpload.js"
import {
  fitDistance, focusMesh, highlightMesh, isMeshClick, meshDetails, resetView, setPlayback, stopOrbit,
} from "../src/components/viewerControls.js"

test("selecting one shared material leaves siblings and the original glow untouched", () => {
  const material = new MeshStandardMaterial({ emissive: 0x113322, emissiveIntensity: 0.3 })
  const left = new Mesh(new BoxGeometry(), material)
  const right = new Mesh(left.geometry, material)
  const clear = highlightMesh(left)
  assert.notEqual(left.material, material)
  assert.equal(right.material, material)
  assert.equal(right.material.emissive.getHex(), 0x113322)
  assert.notEqual(left.material.emissive.getHex(), 0x113322)
  let disposed = false
  left.material.addEventListener("dispose", () => { disposed = true })
  clear()
  assert.equal(disposed, true)
  assert.equal(left.material, material)
  assert.equal(material.emissiveIntensity, 0.3)
})

test("multi-material selection survives display changes and restores exact slots", () => {
  const basic = new MeshBasicMaterial({ color: 0xfebbaa })
  const slots = [basic, new MeshStandardMaterial(), basic]
  const mesh = new Mesh(new BoxGeometry(), slots)
  for (const wireframe of [false, true, false]) {
    setWireframe(mesh, wireframe)
    const clear = highlightMesh(mesh)
    assert.notEqual(mesh.material[0].color.getHex(), basic.color.getHex())
    assert.equal(mesh.material[0], mesh.material[2])
    assert.notEqual(mesh.material[1], slots[1])
    assert.ok(mesh.material.every(material => material.wireframe === wireframe))
    clear()
    assert.equal(mesh.material, slots)
    assert.equal(basic.color.getHex(), 0xfebbaa)
  }
})

test("mesh details distinguish indexed and non-indexed models and name unnamed parts", () => {
  const group = new Group()
  const box = new Mesh(new BoxGeometry())
  const other = new Mesh(box.geometry.toNonIndexed())
  other.name = "Handle"
  group.add(box, other)
  const { stats, labels } = measureModel(group)
  assert.deepEqual(meshDetails(box), { vertices: 24, triangles: 12 })
  assert.deepEqual(meshDetails(other), { vertices: 36, triangles: 12 })
  assert.equal(stats.triangleCount, 24)
  assert.equal(stats.vertexCount, 60)
  assert.equal(labels.get(box), "Mesh 1")
  assert.equal(labels.get(other), "Handle")
})

test("dragging, right clicks and non-mesh hits do not select parts", () => {
  const click = { button: 0, delta: 1, object: new Mesh() }
  assert.ok(isMeshClick(click))
  assert.ok(!isMeshClick({ ...click, delta: 15 }))
  assert.ok(!isMeshClick({ ...click, button: 2 }))
  assert.ok(!isMeshClick({ ...click, object: new Group() }))
})

test("pause and resume keep the current animation time and pose", () => {
  const model = new Group()
  const mixer = new AnimationMixer(model)
  const track = new NumberKeyframeTrack(".position[x]", [0, 2], [0, 10])
  const action = mixer.clipAction(new AnimationClip("move", 2, [track])).play()
  mixer.update(0.5)
  setPlayback(action, false)
  mixer.update(1)
  assert.equal(action.time, 0.5)
  assert.equal(model.position.x, 2.5)
  setPlayback(action, true)
  mixer.update(0.5)
  assert.equal(model.position.x, 5)
})

test("stopping orbit drains inertia without jumping, focus uses world space, reset restores home", () => {
  const camera = new PerspectiveCamera(60, 1.5, 0.01, 100)
  camera.position.set(3, 3, 5)
  const controls = new OrbitControls(camera)
  controls.enableDamping = true
  resetView(controls, 1.2)
  const home = camera.position.clone()
  controls.autoRotate = true
  for (let i = 0; i < 20; i++) controls.update()
  const rotated = camera.position.clone()
  assert.ok(rotated.distanceTo(home) > 0.001)
  stopOrbit(controls)
  controls.update()
  assert.ok(camera.position.distanceTo(rotated) < 1e-8)
  const parent = new Group()
  parent.position.set(1, 0, 0)
  const part = new Mesh(new BoxGeometry(0.3, 0.3, 0.3))
  part.position.set(0, 0.25, 0)
  parent.add(part)
  parent.updateMatrixWorld()
  focusMesh(controls, part)
  assert.ok(controls.target.equals(new Vector3(1, 0.25, 0)))
  assert.ok(camera.position.distanceTo(controls.target) < 1)
  resetView(controls, 1.2)
  controls.update()
  assert.ok(camera.position.distanceTo(home) < 1e-8)
  assert.equal(controls.target.length(), 0)
  assert.equal(controls.autoRotate, false)
  camera.aspect = 0.5
  assert.ok(fitDistance(camera, 1.2) > home.length())
})
