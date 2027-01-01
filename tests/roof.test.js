import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { defaultRoof } from "../src/components/roofSettings.js"
import { floorCover, createRoof, createCeiling, disposeCover } from "../src/components/coverMeshes.js"
import { planRooms } from "../src/components/planRooms.js"
import { samplePlan, saveBuilding, readFloorPlan } from "../src/components/floorEditing.js"
import { startBuilding, editBuilding } from "../src/components/building.js"
import { createBuildingModel } from "../src/components/buildingModel.js"
import { defaultStair, stairFootprint } from "../src/components/stairs.js"

const plan = { imageWidth: 1000, imageHeight: 500 }
function loop(points) {
  return points.map(([x1, y1], i) => {
    const [x2, y2] = points[(i+1) % points.length]
    return { x1, y1, x2, y2, thickness: 0.012 }
  })
}
const box = loop([[0,0],[1,0],[1,1],[0,1]])
const footprint = walls => floorCover(walls, planRooms(walls, plan), plan)
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-4, a + " vs " + b)
function hit(item, x, z) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 1000, z), new THREE.Vector3(0, -1, 0))
  return ray.intersectObject(item)[0]?.point.y
}

test("closed rooms share a roof without internal gables and an L-shaped notch stays open", () => {
  const split = footprint([...box, { ...box[1], x1: 0.5, x2: 0.5 }])
  assert.ok(split.rectangular)
  assert.equal(split.edges.length, 6)
  assert.ok(!split.edges.some(([a,b]) => a.x === 250 && b.x === 250))
  const l = loop([[0,0],[1,0],[1,0.4],[0.4,0.4],[0.4,1],[0,1]])
  const shape = footprint(l)
  assert.equal(shape.rectangular, false)
  for (const style of ["flat","hip","gable"]) {
    const roof = createRoof(shape, 40, { ...defaultRoof, style }, l)
    assert.ok(hit(roof, 100, 160) > 40)
    assert.equal(hit(roof, 300, 160), undefined)
    disposeCover(roof)
  }
})

test("pitched panels meet at the ridge, rotate correctly and hip roofs slope toward all sides", () => {
  const shape = footprint(box)
  const height = (style, rotate = false) => createRoof(shape, 40, { ...defaultRoof, style, rotate, pitch: 30 }, box)
  const flat = height("flat"), hip = height("hip"), gable = height("gable"), rotated = height("gable", true)
  near(hit(flat, 2, 5), hit(flat, 253, 144))
  near(hit(gable, 50, 125), hit(gable, 250, 125))
  near(hit(gable, 250, 125) - hit(gable, 250, 25), 100 * Math.tan(Math.PI / 6))
  near(hit(rotated, 250, 12), hit(rotated, 250, 120))
  assert.ok(hit(hip, 50, 125) < hit(hip, 250, 125))
  assert.ok(hit(hip, 250, 10) < hit(hip, 250, 125))
  for (const item of [flat, hip, gable, rotated]) {
    assert.ok(item.geometry.attributes.position.array.every(Number.isFinite))
    disposeCover(item)
  }
})

test("ceiling mesh leaves the entire rotated stairwell open even across triangle boundaries", () => {
  for (const rotation of [0,90]) {
    const flight = stairFootprint({ ...defaultStair, rotation, x: 0.5, y: 0.5 }, plan)
    const ceiling = createCeiling(footprint(box), 65, "ivory", flight)
    assert.equal(hit(ceiling, 250, 125), undefined)
    assert.equal(hit(ceiling, 250 + flight.halfX - 0.1, 125 + flight.halfZ - 0.1), undefined)
    near(hit(ceiling, 250 + flight.halfX + 0.1, 125), 64.84)
    near(hit(ceiling, 250, 125 + flight.halfZ + 0.1), 64.84)
    disposeCover(ceiling)
  }
  assert.equal(createCeiling(footprint(box), 40, "off"), null)
})

test("open plans use marked estimates and blank floors have no floating geometry", () => {
  assert.equal(footprint(box.slice(0,3)).estimated, true)
  assert.equal(footprint([]), null)
  assert.equal(footprint(box.slice(0,2)), null)
  assert.equal(createRoof(null, 40, defaultRoof, []), null)
  assert.equal(createCeiling(null, 40, "white"), null)
})

test("one top roof and one ceiling per floor, with no rebuild during floor separation", () => {
  const scene = new THREE.Scene()
  const state = editBuilding(startBuilding(samplePlan), { type: "duplicate" })
  const model = createBuildingModel(scene, state.levels, samplePlan)
  const [first, top] = scene.children
  const open = model.arrange(0)
  assert.ok(model.arrange(0, defaultRoof) > open)
  assert.ok(first.getObjectByName("Ceiling"))
  assert.ok(top.getObjectByName("Ceiling"))
  assert.equal(first.getObjectByName("Roof"), undefined)
  const roof = top.getObjectByName("Roof")
  model.arrange(70, defaultRoof)
  assert.equal(top.getObjectByName("Roof"), roof)
  let released = 0
  for (const item of [roof.geometry, roof.material, roof.material.map])
    item.addEventListener("dispose", () => released++)
  model.arrange(0, { ...defaultRoof, style: "none", ceiling: "off" })
  assert.equal(released, 3)
  assert.equal(scene.getObjectByName("Roof"), undefined)
  assert.equal(scene.getObjectByName("Ceiling"), undefined)
  model.dispose()
  assert.equal(scene.children.length, 0)
})

test("roof edits are building-wide, grouped for undo, saved for one or many floors and validated", async () => {
  const initial = startBuilding(samplePlan), gesture = Symbol()
  let state = initial
  for (const pitch of [12, 22, 32]) {
    state = editBuilding(state, { gesture, roof: { ...defaultRoof, style: "hip", pitch, ceiling: "white" } })
  }
  assert.equal(state.levels, initial.levels)
  assert.equal(state.past.length, 1)
  const undo = editBuilding(state, { type: "undo" })
  assert.equal(undo.roof, defaultRoof)
  assert.equal(editBuilding(undo, { type: "redo" }).roof, state.roof)
  for (const s of [state, editBuilding(state, { type: "duplicate" })]) {
    const file = saveBuilding(samplePlan, s)
    const loaded = startBuilding(await readFloorPlan(file))
    assert.deepEqual(loaded.roof, state.roof)
    assert.equal(loaded.levels.length, s.levels.length)
    const data = JSON.parse(await file.text())
    assert.equal(data.version, 8)
    for (const patch of [{ style: "unknown" }, { finish: "constructor" }, { ceiling: 4 }, { pitch: 89 }, { rotate: 1 }]) {
      const edited = { ...data, roof: { ...data.roof, ...patch } }
      await assert.rejects(readFloorPlan(new Blob([JSON.stringify(edited)])), /valid Bluaxoon/)
    }
  }
  assert.equal(editBuilding(state, { type: "restore", initial }).roof, defaultRoof)
})
