import test from "node:test"
import assert from "node:assert/strict"
import { catalog, furnitureBoxes, itemLimit, newItem, placeItem, sampleFurniture } from "../src/components/furniture.js"
import { editHistory, readFloorPlan, samplePlan, saveFloorPlan, startHistory } from "../src/components/floorEditing.js"

const { walls } = samplePlan
const chair = { ...newItem("chair"), x: 0.4, y: 0.6, rotation: 90, scale: 125, color: "#4400dd" }

test("saved layouts restore furniture alongside existing walls and openings", async () => {
  const items = [...sampleFurniture, chair]
  const blob = saveFloorPlan(samplePlan, walls, items)
  assert.equal(JSON.parse(await blob.text()).version, 2)
  const restored = await readFloorPlan(blob)
  assert.deepEqual(restored.furniture, items)
  assert.deepEqual(furnitureBoxes(restored.furniture, restored), furnitureBoxes(items, samplePlan))
  const original = saveFloorPlan(samplePlan, walls)
  assert.equal(JSON.parse(await original.text()).version, 1)
  const legacy = await readFloorPlan(original)
  assert.deepEqual(legacy.furniture, [])
  assert.deepEqual(restored.walls, legacy.walls)
})

test("invalid, missing and oversized furniture lists are rejected", async () => {
  const load = furniture => readFloorPlan(new Blob([JSON.stringify({
    type: "bluaxoon-floor", version: 2, ...samplePlan, furniture,
  })]))
  const invalid = [{ kind: "__proto__" }, { kind: "constructor" }, { color: "red" },
    { rotation: -1 }, { rotation: 360 }, { rotation: 30.5 }, { scale: 24 }, { scale: 201 },
    { scale: "100" }, { x: -0.1 }, { y: 1.01 }, { x: null }]
  for (const patch of invalid) await assert.rejects(load([{ ...chair, ...patch }]), /valid Bluaxoon/)
  for (const list of [undefined, {}, [null], Array(itemLimit + 1).fill(chair)]) {
    await assert.rejects(load(list), /valid Bluaxoon/)
  }
  assert.equal((await load(Array(itemLimit).fill(chair))).furniture.length, itemLimit)
})

test("wall and furniture edits share history and one slider gesture undoes in a single step", () => {
  const initial = startHistory(walls)
  const placed = editHistory(initial, { furniture: [chair] })
  const movedWall = editHistory(placed, { walls: walls.slice(1) })
  const gesture = Symbol()
  const resized = [130, 140, 150].reduce((state, scale) =>
    editHistory(state, { gesture, furniture: [{ ...chair, scale }] }), movedWall)
  assert.equal(resized.past.length, 3)
  const undoSize = editHistory(resized, { type: "undo" })
  assert.deepEqual(undoSize.furniture, [chair])
  assert.equal(undoSize.walls, movedWall.walls)
  assert.equal(editHistory(undoSize, { type: "redo" }).furniture[0].scale, 150)
  const undoWall = editHistory(undoSize, { type: "undo" })
  assert.equal(undoWall.walls, walls)
  assert.deepEqual(editHistory(undoWall, { type: "undo" }).furniture, [])
  assert.deepEqual(editHistory(undoWall, { furniture: [] }).future, [])
})

test("3D picking indices, orientation, finish and scale follow the plan", () => {
  const boxes = furnitureBoxes([{ ...newItem("desk"), x: 0.5, y: 0.5 }, chair], samplePlan)
  const parts = boxes.filter(box => box.itemIndex === 1)
  assert.equal(parts.length, catalog.chair.parts.length)
  const back = parts.at(-1)
  assert.equal(back.color, chair.color)
  assert.equal(back.angle, -Math.PI / 2)
  assert.equal(back.length, 46 * 0.625)
  assert.equal(back.x, 200 + 21 * 0.625)
  assert.equal(back.z, 210)
  assert.ok(boxes.some(box => box.itemIndex === 0))
})

test("rotated furniture stays on the floor and within wide, tall and narrow drawings", () => {
  const epsilon = 1e-8
  for (const [imageWidth, imageHeight] of [[1000,700], [600,1200], [2000,120], [100,900]]) {
    const plan = { imageWidth, imageHeight }
    const unit = 500 / Math.max(imageWidth, imageHeight)
    for (const kind of Object.keys(catalog)) {
      for (const rotation of [0, 37, 90, 180, 359]) for (const scale of [25, 100, 200]) {
        for (const point of [{ x: -1, y: 2 }, { x: 2, y: -1 }]) {
          const item = placeItem(plan, { ...newItem(kind), scale, rotation }, point)
          const boxes = furnitureBoxes([item], plan)
          assert.ok(Math.abs(Math.min(...boxes.map(b => b.y - b.height / 2))) < epsilon)
          for (const { x, z, angle, length, thickness } of boxes) {
            const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
            const dx = (length * c + thickness * s) / 2
            const dz = (length * s + thickness * c) / 2
            assert.ok(x - dx >= -epsilon && x + dx <= imageWidth * unit + epsilon, kind)
            assert.ok(z - dz >= -epsilon && z + dz <= imageHeight * unit + epsilon, kind)
          }
        }
      }
    }
  }
})
