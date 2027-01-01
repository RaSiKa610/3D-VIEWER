import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { startBuilding, editBuilding } from "../src/components/building.js"
import { createBuildingModel } from "../src/components/buildingModel.js"
import { samplePlan, readFloorPlan, saveBuilding } from "../src/components/floorEditing.js"
import { planRooms } from "../src/components/planRooms.js"
import { planGeometry } from "../src/components/planGeometry.js"
import { gardenSample, defaultYard, yardItem, yardLimit, dimensions, placementIssue, readYard } from "../src/components/landscape.js"
import { createLandscape, facadeGeometry } from "../src/components/landscapeMeshes.js"
import { siteInteraction } from "../src/components/siteInteraction.js"

const plan = samplePlan
const rooms = planRooms(plan.walls, plan).rooms
const issue = item => placementIssue(item, plan, plan.walls, rooms)
const state = startBuilding(plan)
const yard = { ...defaultYard, items: [yardItem("tree", 290, 210)] }

test("yard placement checks boundaries, closed rooms, rotated footprints and diagonal walls", () => {
  for (const item of gardenSample.items) assert.equal(issue(item), "")
  assert.match(issue(yardItem("tree", 0, 0)), /outside/)
  assert.match(issue(yardItem("pool", 340, 260)), /plot/)
  const hedge = yardItem("hedge", 230, 20)
  assert.match(issue(hedge), /walls/)
  const rotated = { ...hedge, rotation: 90 }
  assert.equal(issue(rotated), "")
  assert.deepEqual(dimensions(rotated), { width: 18, depth: 68 })
  const diagonal = [{ x1: 0, y1: 0, x2: 1, y2: 1, thickness: 0.01 }]
  assert.match(placementIssue(yardItem("pine", 50, 35), plan, diagonal, []), /walls/)
  assert.equal(placementIssue(yardItem("pine", 50, -35), plan, diagonal, []), "")
})

test("facade faces point outwards and skip interior partitions and openings", () => {
  const { boxes } = planGeometry(plan.walls, plan.imageWidth, plan.imageHeight)
  const geometry = facadeGeometry(boxes, rooms, plan)
  assert.equal(geometry.attributes.position.count, boxes.filter(b => b.index < 7).length * 6)
  const skin = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
  const ray = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, 1))
  assert.equal(ray(90, 20).intersectObject(skin).length, 1)
  assert.equal(ray(162.5, 20).intersectObject(skin).length, 0)
  assert.equal(ray(162.5, 1).intersectObject(skin).length, 1)
  geometry.dispose()
  skin.material.dispose()
})

test("exterior finishes can be changed or removed without changing interior walls", () => {
  const scene = new THREE.Scene()
  const model = createBuildingModel(scene, state.levels, plan)
  model.arrange(0, state.roof, "cedar")
  const facade = scene.getObjectByName("Facade")
  const first = facade.material.map
  let disposed = false
  first.addEventListener("dispose", () => { disposed = true })
  model.arrange(0, state.roof, "brick")
  assert.equal(disposed, true)
  assert.equal(scene.getObjectByName("Facade"), facade)
  assert.notEqual(first, facade.material.map)
  model.arrange(0, state.roof, "original")
  assert.equal(scene.getObjectByName("Facade"), undefined)
  assert.equal(state.walls[0].finish, undefined)
  scene.updateMatrixWorld()
  const towardHouse = new THREE.Raycaster(new THREE.Vector3(0, 500, 0), new THREE.Vector3(0,-1,0))
  assert.ok(model.nearestSurface(towardHouse) < 500)
  towardHouse.ray.origin.x = 310
  assert.equal(model.nearestSurface(towardHouse), Infinity)
  model.dispose()
})

test("landscape batches stay bounded, support picking and release resources", () => {
  const scene = new THREE.Scene()
  const site = createLandscape(scene, plan)
  site.update(gardenSample)
  assert.equal(site.root.children.filter(c => c.isInstancedMesh).length, 4)
  site.update(yard)
  scene.updateMatrixWorld()
  const ray = new THREE.Raycaster(new THREE.Vector3(290, 200, 210), new THREE.Vector3(0, -1, 0))
  assert.equal(site.pick(ray), 0)
  assert.equal(site.pick(ray, 10), null)
  site.update({ ...yard, items: Array(yardLimit).fill(yard.items[0]) })
  assert.equal(site.root.children.length, 6)
  site.update(defaultYard)
  assert.equal(site.pick(ray), null)
  let released = 0
  for (const child of site.root.children) child.geometry.addEventListener("dispose", () => released++)
  site.dispose()
  assert.equal(released, 6)
  assert.equal(scene.children.length, 0)
})

test("placement ray matches the ground under an offset canvas in perspective and top view and ignores drags", () => {
  const camera = new THREE.PerspectiveCamera(47, 1.5, 1, 30000)
  const canvas = new EventTarget()
  canvas.style = {}
  canvas.getBoundingClientRect = () => ({ left: 124, top: 82, width: 900, height: 600 })
  const site = createLandscape(new THREE.Scene(), plan)
  site.root.position.y = -110
  const control = siteInteraction(canvas, camera, site, () => {})
  const placed = []
  control.update({ placing: yard.items[0], issue, place: item => placed.push(item) })
  for (const position of [[400, 780, 820], [0, 1050, 0.01]]) {
    camera.position.set(...position)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const target = new THREE.Vector3(277, -110, 172).project(camera)
    const send = (type, offset = 0) => canvas.dispatchEvent(Object.assign(new Event(type), {
      button: 0, isPrimary: true, pointerId: 1,
      clientX: 124 + (target.x + 1) * 450 + offset, clientY: 82 + (1 - target.y) * 300,
    }))
    send("pointerdown")
    send("pointermove", 12)
    send("pointerup")
    send("pointerdown")
    send("pointerup")
    assert.ok(Math.abs(placed.at(-1).x - 277) < 1e-6)
    assert.ok(Math.abs(placed.at(-1).z - 172) < 1e-6)
  }
  assert.equal(placed.length, 2)
  control.dispose()
  site.dispose()
})

test("yard changes work with undo, redo, reset and single or multiple floor saves", async () => {
  const gesture = Symbol()
  const first = editBuilding(state, { yard, gesture })
  const final = editBuilding(first, { yard: gardenSample, gesture })
  assert.equal(final.past.length, 1)
  assert.equal(final.levels, state.levels)
  const undo = editBuilding(final, { type: "undo" })
  assert.equal(undo.yard, defaultYard)
  assert.equal(editBuilding(undo, { type: "redo" }).yard, gardenSample)
  assert.equal(editBuilding(final, { type: "restore", initial: state }).yard, defaultYard)
  for (const current of [final, editBuilding(final, { type: "duplicate" })]) {
    const file = saveBuilding(plan, current)
    assert.equal(JSON.parse(await file.text()).version, 9)
    const restored = startBuilding(await readFloorPlan(file))
    assert.deepEqual(restored.yard, gardenSample)
    assert.deepEqual(restored.roof, current.roof)
    assert.equal(restored.active, current.active)
    assert.equal(restored.levels.length, current.levels.length)
  }
  assert.equal(JSON.parse(await saveBuilding(plan, state).text()).version, 1)
})

test("reject malformed landscape settings and ignore unrecognized data fields", () => {
  for (const patch of [{ facade: "constructor" }, { ground: "invalid" }, { items: Array(yardLimit + 1).fill(yard.items[0]) }])
    assert.throws(() => readYard({ ...yard, ...patch }, plan))
  for (const patch of [{ kind: "__proto__" }, { size: 5 }, { rotation: 20 }, { x: -900 }, { z: Infinity }])
    assert.throws(() => readYard({ ...yard, items: [{ ...yard.items[0], ...patch }] }, plan))
  assert.deepEqual(readYard({ ...yard, extra: "ignored" }, plan), yard)
})
