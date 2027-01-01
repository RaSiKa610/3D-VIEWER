import test from "node:test"
import assert from "node:assert/strict"
import { Scene } from "three"
import { kitchen } from "../src/components/kitchen.js"
import { placement, layouts, kitchenTool, moduleScale } from "../src/components/kitchenLayout.js"
import { itemLimit, furnitureBoxes, newItem, readFurniture, itemDimensions, itemParts } from "../src/components/furniture.js"
import { createFurnitureMeshes } from "../src/components/furnitureMeshes.js"
import { readFloorPlan, saveBuilding } from "../src/components/floorEditing.js"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { furnitureSize, measured } from "../src/components/planMeasurements.js"
import { roomLabels } from "../src/components/roomLabels.js"
import { planRooms } from "../src/components/planRooms.js"
import { planTour } from "../src/components/guidedTour.js"
import { createWalkWorld } from "../src/components/walkWorld.js"

const plan = { imageWidth: 1000, imageHeight: 700 }
const context = { plan, walls: [], items: [] }
const center = { x: 0.5, y: 0.5 }
const north = { x1: 0.1, x2: 0.9, y1: 0.1, y2: 0.1, thickness: 0.02, height: 0.26 }
const walls = [north, { ...north, x1: 0.9, y2: 0.9 }, { ...north, y1: 0.9, y2: 0.9 }, { ...north, x2: 0.1, y2: 0.9 }]
const counter = newItem("counter")

test("all layouts rotate as one group and contain only independent non-overlapping units", () => {
  for (const [key, layout] of Object.entries(layouts)) {
    for (const rotation of [0,90,180,270]) {
      const tool = { ...kitchenTool(null, 200, key), rotation }
      const { pieces, error } = placement(tool, center, { ...context, walls })
      assert.equal(error, undefined)
      assert.equal(pieces.length, layout.pieces.length)
      assert.deepEqual(readFurniture(pieces, plan), pieces)
      for (const [index, item] of pieces.entries()) {
        assert.equal(placement(item, item, { ...context, walls, items: pieces }, index).error, undefined, key)
      }
      assert.ok(pieces.some(p => p.kind === "sink"))
      assert.ok(pieces.some(p => p.upper === "hood"))
    }
  }
})

test("snap respects both sides of walls, neighboring units, rotation and the off switch", () => {
  const snap = { ...context, walls: [north], tolerance: 8 }
  const above = placement(counter, { x: 0.5, y: 42/700 }, snap)
  assert.equal(above.pieces[0].y, 45/700)
  const below = placement({ ...counter, rotation: 90 }, { x: 0.5, y: 102/700 }, snap)
  assert.equal(below.pieces[0].y, 100/700)
  const point = { x: 0.543, y: 0.506 }
  const items = [{ ...counter, ...center }]
  const result = placement(counter, point, { ...snap, items })
  assert.equal(result.snapped, true)
  assert.equal(result.pieces[0].x, 0.54)
  assert.equal(result.pieces[0].y, 0.5)
  assert.equal(placement(counter, point, { ...context, items }).pieces[0].x, point.x)
  const row = placement(kitchenTool(null, 100, "straight"), { x: 0.5, y: 98/700 }, snap)
  assert.ok(row.pieces.every(item => item.y === 95/700))
})

test("placement checks openings, diagonal walls, stairwells, existing furniture and limits", () => {
  const layout = kitchenTool(null, 150, "straight")
  const door = { ...north, opening: { kind: "door", width: 0.12, center: 0.5 } }
  assert.match(placement(counter, { x: 0.5, y: 100/700 }, { ...context, walls: [door] }).error, /doorway/)
  assert.match(placement(layout, center, { ...context, walls: [{ ...north, y2: 0.9 }] }).error, /wall/)
  assert.ok(placement(layout, center, { ...context, flights: [{ unit: 0.5, x: 250, z: 175, halfX: 20, halfZ: 8 }] }).error)
  const chair = { ...newItem("chair"), ...center, rotation: 37 }
  assert.ok(placement(layout, center, { ...context, items: [chair] }).error)
  assert.match(placement(layout, center, { ...context, items: Array(itemLimit-1).fill(chair) }).error, /limit/)
  assert.match(placement(layout, center, { ...context, plan: { ...plan, imageWidth: 100 } }).error, /large/)
})

test("calibration gives a 60 cm deep counter, width changes preserve depth, upper units change inspection height", () => {
  const calibration = { metersPerPixel: 0.02, unit: "m" }
  const item = { ...counter, scale: moduleScale(plan, walls, calibration), span: 125 }
  const size = furnitureSize(plan, item)
  assert.deepEqual(Object.values(size).map(n => measured(n,calibration)), [1, 0.6, 0.9])
  assert.equal(furnitureSize(plan, { ...item, upper: "cabinet" }).height, 110)
  assert.equal(moduleScale(plan,[{ ...north, height: 0.13 }]), 100)
})

test("kitchen geometry shares four batches and fits the footprint including attachments", () => {
  const items = []
  for (const [kind, design] of Object.entries(kitchen)) for (const upper of design.upper) {
    const item = { ...newItem(kind), ...center, upper, span: 120, finish: "wood", worktop: "oak" }
    items.push(item)
    const { width, depth, height } = itemDimensions(item)
    for (const p of itemParts(item)) {
      assert.ok(2*Math.abs(p.x) + p.width <= width+1e-6, kind)
      assert.ok(2*Math.abs(p.z) + p.depth <= depth+1e-6, kind)
      assert.ok(p.bottom >= 0 && p.bottom+p.height <= height+1e-6, kind)
    }
  }
  const pool = createFurnitureMeshes(new Scene())
  const meshes = pool.update(furnitureBoxes(items, plan))
  assert.ok(meshes.length <= 4)
  assert.ok(meshes.every(m => m.instanceMatrix.array.every(Number.isFinite)))
  pool.dispose()
})

test("one-step layout history and multi-floor saves preserve finishes, width and upper appliances", async () => {
  const initial = startBuilding({ ...plan, walls })
  const { pieces } = placement(kitchenTool(null, 150, "island"), center, context)
  const changed = editBuilding(initial, { furniture: pieces })
  const undone = editBuilding(changed, { type: "undo" })
  assert.deepEqual(undone.furniture, [])
  assert.deepEqual(editBuilding(undone, { type: "redo" }).furniture, pieces)
  const second = editBuilding(changed, { type: "duplicate" })
  const furniture = pieces.map(p => ({ ...p, span: 88, worktop: "slate", finish: "wood", color: "#aa8550" }))
  const saved = saveBuilding(plan,editBuilding(second,{ furniture }))
  const loaded = await readFloorPlan(saved)
  assert.deepEqual(loaded.levels[0].furniture, pieces)
  assert.deepEqual(loaded.levels[1].furniture, furniture)
  for (const options of [{ span: 0 }, { span: 1000 }, { span: "90" }, { upper: "hood" }, { finish: "unknown" }, { worktop: "__proto__" }]) {
    assert.throws(() => readFurniture([{ ...counter, ...center, ...options }], plan))
  }
})

test("walkthrough blocks resized units, tour uses Kitchen and manual room names win", () => {
  const { rooms } = planRooms(walls, plan)
  const furniture = [{ ...counter, ...center, span: 150 }]
  const world = createWalkWorld({ ...plan, walls, rooms, furniture })
  assert.equal(world.clear(264,175,0.1), false)
  assert.equal(world.clear(266,175,0.1), true)
  assert.equal(planTour(startBuilding({ ...plan, walls, furniture }).levels, plan)[0].name, "Kitchen")
  const row = roomLabels(rooms, furniture, [{ ...center, name: "Pantry" }], plan)[0]
  assert.equal(row.auto, "Kitchen")
  assert.equal(row.name, "Pantry")
})
