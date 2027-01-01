import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { startBuilding, editBuilding, floorLimit } from "../src/components/building.js"
import { readFloorPlan, samplePlan, saveBuilding } from "../src/components/floorEditing.js"
import { sampleFurniture } from "../src/components/furniture.js"
import { defaultLighting, newLight } from "../src/components/floorLighting.js"
import { plainPlan, preset } from "../src/components/planFinishes.js"
import { constrainStair, defaultStair, floorFlights, levelRise, stairConflict, suggestStair } from "../src/components/stairs.js"
import { createStairMesh, disposeStairs } from "../src/components/stairMeshes.js"
import { createBuildingModel } from "../src/components/buildingModel.js"
import { createWalkWorld } from "../src/components/walkWorld.js"

const stair = { ...defaultStair, x: 0.165, y: 0.48, width: 6, rotation: 90 }
const lower = {
  walls: samplePlan.walls.map(w => ({ ...w, height: 0.13 })), furniture: sampleFurniture, stair,
  surfaces: { ...plainPlan, floor: preset("tile") },
}
const upper = {
  ...lower, stair: null, lighting: { ...defaultLighting, mode: "night", lights: [newLight(0.25, 0.3)] },
}
const plan = { ...samplePlan, levels: [lower, upper], calibration: { unit: "m", metersPerPixel: 0.02 } }
const edit = (state, type, index) => editBuilding(state, { type, index })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " vs " + b)

test("blank and duplicate floors edit independently with shared calibration and bounded history", () => {
  const initial = startBuilding(plan)
  let state = edit(initial, "duplicate")
  assert.equal(state.active, 2)
  assert.equal(state.stair, null)
  assert.deepEqual(state.walls, initial.walls)
  state = editBuilding(state, { walls: [], furniture: [], calibration: { unit: "ft", metersPerPixel: 0.05 } })
  assert.deepEqual(state.levels[0].walls, initial.walls)
  const first = edit(state, "switch", 0)
  assert.equal(first.calibration.unit, "ft")
  assert.equal(first.past.length, state.past.length)
  assert.deepEqual(first.furniture, sampleFurniture)
  assert.equal(edit(first, "removeFloor"), first)
  assert.equal(edit(first, "switch", 10), first)
  for (let i = 0; i < floorLimit; i++) state = edit(state, "blank")
  assert.equal(state.levels.length, floorLimit)
  assert.equal(edit(state, "duplicate"), state)
  assert.equal(state.lighting, defaultLighting)
  assert.deepEqual(state.walls, [])
})

test("stair dragging groups into one edit and removing a middle floor drops both links reversibly", () => {
  let state = edit(startBuilding(plan), "blank")
  state = edit(state, "switch", 1)
  const gesture = Symbol()
  for (const x of [0.35, 0.45, 0.5]) state = editBuilding(state, { stair: { ...defaultStair, x }, gesture })
  assert.equal(state.past.length, 2)
  assert.equal(floorFlights(state.levels, 1, plan).length, 2)
  assert.equal(edit(state, "undo").stair, null)
  const removed = edit(state, "removeFloor")
  assert.equal(removed.levels.length, 2)
  assert.equal(removed.active, 0)
  assert.equal(removed.stair, null)
  const restored = edit(removed, "undo")
  assert.deepEqual(restored.levels, state.levels)
  assert.equal(restored.active, 1)
  assert.equal(edit(restored, "redo").stair, null)
})

test("both ends of a flight agree on the opening and top step after rotating or moving", () => {
  for (const rotation of [0, 90, 180, 270]) {
    const next = constrainStair({ ...stair, rotation, x: 0, y: 1 }, plan)
    const { levels } = startBuilding({ ...plan, levels: [{ ...lower, stair: next }, upper] })
    const [up] = floorFlights(levels, 0, plan), [down] = floorFlights(levels, 1, plan)
    assert.ok(up.up && !down.up)
    assert.equal(up.destination, 1)
    assert.equal(down.destination, 0)
    close(up.x - up.halfX, 0)
    close(up.z + up.halfZ, up.d)
    assert.equal(up.rise, 65)
    const meshes = [up, down].map(f => createStairMesh([f]))
    const [a, b] = meshes.map(mesh => {
      const matrix = new THREE.Matrix4()
      mesh.getMatrixAt((next.steps - 1) * 2, matrix)
      return matrix.elements
    })
    close(a[12], b[12])
    close(a[14], b[14])
    close(a[13] - b[13], 65)
    close(b[13] + b[5] / 2, 0)
    meshes.forEach(disposeStairs)
  }
})

test("both floors participate in clearance warnings and landing travel", () => {
  const { levels } = startBuilding(plan)
  assert.equal(stairConflict(stair, plan, levels, 0), "")
  assert.equal(stairConflict(suggestStair(plan, levels, 0), plan, levels, 0), "")
  assert.match(stairConflict({ ...stair, x: 0.55 }, plan, levels, 0), /wall/)
  const blocked = { ...upper, furniture: [{ ...sampleFurniture[0], x: stair.x, y: stair.y }] }
  assert.match(stairConflict(stair, plan, [lower, blocked], 0), /Floor 2/)
  for (const index of [0, 1]) {
    const flights = floorFlights(levels, index, plan)
    const world = createWalkWorld({ ...plan, ...levels[index], flights })
    assert.ok(world.arrive(stair))
    assert.equal(world.nearbyStair().destination, 1 - index)
    assert.equal(world.relocate(flights[0].x, flights[0].z), false)
    assert.ok(world.relocate(225, 248))
    assert.equal(world.nearbyStair(), undefined)
  }
})

test("full model spacing preserves real rise and upper floor cutouts across room patches", () => {
  const scene = new THREE.Scene()
  const { levels } = startBuilding(plan)
  const building = createBuildingModel(scene, levels, plan)
  const joined = building.arrange(0)
  const [ground, top] = scene.children
  close(top.position.y - ground.position.y, levelRise(lower))
  assert.ok(building.arrange(75) > joined)
  close(top.position.y - ground.position.y, 140)
  const cutouts = top.children.filter(m => m.material?.userData.stairwell)
  assert.equal(cutouts.length, 4)
  for (const mesh of cutouts) {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    mesh.material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader, /stairwell.zw/)
    const box = shader.uniforms.stairwell.value
    close(box.x, stair.x * 500 - 250)
    close(box.y, stair.y * 350 - 175)
    close(box.z, 15)
    close(box.w, 55)
  }
  building.dispose()
  assert.equal(scene.children.length, 0)
})

test("version 7 restores all levels, active floor, stairs, lighting and scale without image data", async () => {
  const state = edit(startBuilding(plan), "switch", 1)
  const file = saveBuilding({ ...plan, previewPng: "private-image", source: "private-source" }, state)
  const text = await file.text()
  assert.equal(JSON.parse(text).version, 7)
  assert.ok(!text.includes("private-"))
  const restored = startBuilding(await readFloorPlan(file))
  assert.equal(restored.active, 1)
  assert.deepEqual(restored.levels, state.levels)
  assert.deepEqual(restored.calibration, plan.calibration)
  assert.equal(restored.past.length, 0)
  const legacy = saveBuilding(samplePlan, startBuilding(samplePlan))
  assert.equal(JSON.parse(await legacy.text()).version, 1)
  assert.equal(startBuilding(await readFloorPlan(legacy)).levels.length, 1)
})

test("reject impossible stair dimensions, dangling links, invalid floors and excess levels", async () => {
  const data = JSON.parse(await saveBuilding(plan, startBuilding(plan)).text())
  const [a, b] = data.levels
  const invalid = [{ active: -1 }, { levels: [] }, { levels: Array(floorLimit + 1).fill(b) },
    { levels: [a, a] }, { levels: [a, { ...b, walls: null }] }]
  for (const change of [{ x: 0 }, { rotation: 13 }, { finish: "constructor" }, { steps: 9000 }, { run: -1 }]) {
    invalid.push({ levels: [{ ...a, stair: { ...stair, ...change } }, b] })
  }
  for (const patch of invalid) {
    const file = new Blob([JSON.stringify({ ...data, ...patch })])
    await assert.rejects(readFloorPlan(file), /valid Bluaxoon/)
  }
})
