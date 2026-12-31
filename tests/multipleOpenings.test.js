import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { editHistory, readFloorPlan, saveFloorPlan, startHistory } from "../src/components/floorEditing.js"
import { openingPreview, planGeometry } from "../src/components/planGeometry.js"
import { createOpeningMeshes } from "../src/components/openingMeshes.js"
import { preset } from "../src/components/planFinishes.js"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { fitOpening, insertOpening, largestGap, leftEdge, moveOpening, openingSpace, readOpenings,
  rightEdge, wallDashes, wallOpenings, withOpenings } from "../src/components/wallOpenings.js"

const plan = { imageWidth: 1000, imageHeight: 500 }
const wall = { x1: 0, y1: 0.5, x2: 1, y2: 0.5, thickness: 0.012, height: 0.12 }
const list = [
  { kind: "door", center: 0.18, width: 0.1 },
  { kind: "window", center: 0.45, width: 0.2, details: { style: "sliding", top: 90, sill: 30, slide: 42 } },
  { kind: "door", center: 0.76, width: 0.12, details: { style: "glazed", hinge: "right", finish: "walnut" } },
]
const multi = withOpenings(wall, list)
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " != " + b)
const geometry = walls => planGeometry(walls, plan.imageWidth, plan.imageHeight)

test("insert into the largest free span, then remove independently back to a solid wall", () => {
  const original = withOpenings(wall, [list[0]])
  const next = insertOpening(wallOpenings(original), "window", 0.3)
  assert.equal(next.slot, 1)
  assert.equal(next.list[0], list[0])
  close(next.list[1].center, 0.625)
  const both = withOpenings(original, next.list)
  assert.ok(!both.opening && both.openings.length === 2)
  assert.deepEqual(withOpenings(both, [list[0]]), original)
  assert.deepEqual(withOpenings(original, []), wall)
  let full = next.list
  while (largestGap(full)) {
    full = insertOpening(full, "door", 0.05).list
    assert.ok(full.length <= 14)
    readOpenings({ openings: full }, 5)
  }
  assert.equal(insertOpening(full, "window", 0.3), null)
})

test("resize and drag respect wall ends and both neighbors on diagonal and reversed walls", () => {
  const big = fitOpening({ ...list[1], width: 0.9 }, openingSpace(list, 1))
  close(leftEdge(big), rightEdge(list[0]) + 0.02)
  close(rightEdge(big), leftEdge(list[2]) - 0.02)
  const diagonal = { ...multi, x1: 1, x2: 0, y1: 0, y2: 1 }
  const from = { x: 0.5, y: 0.5 }
  const moved = moveOpening(diagonal, 1, from, { x: 0.45, y: 0.55 }, plan)
  close(moved.openings[1].center, 0.5)
  assert.equal(moved.openings[0], list[0])
  assert.equal(moved.openings[2], list[2])
  close(list[1].center, 0.45)
  const first = moveOpening(diagonal, 0, from, { x: 1.5, y: 0 }, plan)
  close(leftEdge(first.openings[0]), 0)
  const last = moveOpening(diagonal, 2, from, { x: -1, y: 1 }, plan)
  close(rightEdge(last.openings[2]), 1)
  const dragged = moveOpening(diagonal, 1, from, { x: -1, y: 1 }, plan)
  close(rightEdge(dragged.openings[1]), leftEdge(list[2]) - 0.02)
})

test("2D gaps, lintels, sills and close-ups follow the same wall positions", () => {
  const dashes = wallDashes(list).split(" ").map(Number)
  const { boxes, openings } = geometry([multi])
  assert.equal(boxes.length, 8)
  assert.equal(openings.length, 3)
  let at = 0
  for (const o of openings) {
    const i = o.slot
    at += dashes[i * 2]
    close(at * 500, o.x - o.width / 2)
    close(dashes[i * 2 + 1] * 500, o.width)
    at += dashes[i * 2 + 1]
    assert.equal(o.index, 0)
    const spans = boxes.filter(box => box.slot === i)
    assert.equal(spans.length, o.kind === "window" ? 2 : 1)
    close(spans[0].y - spans[0].height / 2, o.top)
    assert.equal(openingPreview(o, 0, 0).openings[0].slot, i)
  }
  close(boxes.at(-2).height, 18)
  close(boxes.filter(b => b.slot == null).reduce((n, b) => n + b.length, 0) +
    openings.reduce((n, o) => n + o.width, 0), 500)
})

test("raycasting selects the right frame on a shared wall after removing a neighbor", () => {
  const fixtures = createOpeningMeshes(new THREE.Scene())
  for (const items of [list, list.slice(1)]) {
    const { openings } = geometry([wall, withOpenings(wall, items)])
    const meshes = fixtures.update(openings)
    for (const o of openings) {
      const ray = new THREE.Raycaster(new THREE.Vector3(o.x, (o.bottom + o.top) / 2, 250),
        new THREE.Vector3(0, 0, -1))
      const [hit] = ray.intersectObjects(meshes, false)
      assert.equal(hit.object.userData.walls[hit.instanceId], 1)
      assert.equal(hit.object.userData.slots[hit.instanceId], o.slot)
    }
  }
  fixtures.dispose()
})

test("walkthrough opens each door independently while the window stays blocked", () => {
  const world = createWalkWorld({ ...plan, walls: [multi] })
  for (const slot of [0, 2]) {
    assert.ok(world.reset(list[slot].center * 500, 150))
    assert.equal(world.nearbyDoor().frame.slot, slot)
    assert.equal(world.openings[slot].options.angle, 0)
    assert.ok(world.toggleDoor())
    for (let i = 0; i < 30; i++) world.move(1, 0, 0.05)
    assert.ok(world.player.z < 120)
  }
  assert.equal(world.openings[0].options.angle, 90)
  assert.equal(world.openings[2].options.angle, 90)
  assert.equal(world.relocate(225, 125), false)
  assert.equal(world.openings[1].options.slide, 42)
  assert.equal(list[0].details, undefined)
})

test("undo, redo and version 5 files preserve styles, calibration, wall finish and legacy openings", async () => {
  const legacy = withOpenings(wall, [list[0]])
  const styled = { ...multi, finish: preset("brick") }
  const state = editHistory(startHistory([legacy]), { walls: [styled, legacy] })
  const undo = editHistory(state, { type: "undo" })
  assert.deepEqual(undo.walls, [legacy])
  const redo = editHistory(undo, { type: "redo" })
  const scale = { metersPerPixel: 0.02, unit: "m" }
  const file = saveFloorPlan(plan, redo.walls, [], scale)
  assert.equal(JSON.parse(await file.text()).version, 5)
  const read = await readFloorPlan(file)
  assert.deepEqual(geometry(read.walls), geometry(redo.walls))
  assert.deepEqual(read.calibration, scale)
  assert.deepEqual(read.walls[0].finish, styled.finish)
  assert.deepEqual(read.walls[1], legacy)
  assert.equal(JSON.parse(await saveFloorPlan(plan, [legacy]).text()).version, 1)
})

test("imports sort valid openings and reject overlaps, conflicting fields and invalid designs", async () => {
  const read = value => readFloorPlan(saveFloorPlan(plan, [value]))
  const sorted = await read({ ...multi, openings: [...list].reverse() })
  assert.deepEqual(geometry(sorted.walls), geometry([multi]))
  for (const openings of [[], null, [list[0]], [list[0], list[0]], [list[0], { ...list[1], center: 0.34 }],
    [list[0], { ...list[1], details: { sill: 95 } }], [list[0], { ...list[2], center: 1 }]]) {
    await assert.rejects(read({ ...wall, openings }), /valid Bluaxoon/)
  }
  await assert.rejects(read({ ...multi, opening: list[0] }), /valid Bluaxoon/)
})
