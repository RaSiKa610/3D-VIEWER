import assert from "node:assert/strict"
import test from "node:test"
import { startHistory, editHistory, readFloorPlan, saveFloorPlan, samplePlan, wallLength } from "../src/components/floorEditing.js"
import { newItem, placeItem } from "../src/components/furniture.js"
import { calibrate, dimension, measured, furnitureSize, furniturePercent } from "../src/components/planMeasurements.js"
import { planRooms, outlineRoom, cornerLimit, outlineLimit } from "../src/components/planRooms.js"

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " vs " + b)
const plan = { imageWidth: 600, imageHeight: 800 }
const wall = (x1, y1, x2, y2) => ({ x1, y1, x2, y2, thickness: 0.01 })
const rectangle = (a, b) => [wall(a, a, b, a), wall(b, a, b, b), wall(b, b, a, b), wall(a, b, a, a)]
const box = rectangle(0, 1)
const metric = calibrate(450, 4.5, "m")
const triangle = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]

test("reference lengths use each image axis, with exact feet and squared conversions", () => {
  const length = wallLength(wall(0, 0, 1, 1), plan)
  assert.equal(length, 1000)
  const ft = calibrate(length, 10, "ft")
  close(measured(1000, ft), 10)
  close(measured(1000, { ...ft, unit: "m" }), 3.048)
  close(measured(480000, ft, 2), 48)
  assert.equal(dimension(450, metric), "4.50 m")
  assert.equal(dimension(450, null), "450 px")
  for (const n of [0, -2, NaN, Infinity, 1e90]) assert.equal(calibrate(450, n, "m"), null)
  assert.equal(calibrate(0, 2, "m"), null)
  assert.equal(calibrate(450, 2, "mm"), null)
})

test("sample rooms keep doors and windows and report areas to a thousandth", () => {
  const { rooms, open, total } = planRooms(samplePlan.walls, samplePlan)
  assert.deepEqual(rooms.map(r => dimension(r.area, metric, 2)), ["23.85 m²", "10.325 m²", "8.225 m²"])
  assert.equal(dimension(total, metric, 2), "42.40 m²")
  assert.equal(open, false)
  assert.equal(rooms.length, 3)
  for (const room of rooms) assert.ok(room.label)
})

test("crossings, T-junctions, reversed duplicates and partial overlaps split unique faces", () => {
  const result = planRooms([...box, wall(0.5, 0, 0.5, 1), wall(1, 0.5, 0, 0.5),
    wall(1, 0, 0, 0), wall(0, 0.5, 0.2, 0.5)], plan)
  assert.deepEqual(result.rooms.map(r => r.area), [120000, 120000, 120000, 120000])
  assert.equal(result.total, 480000)
  const diagonal = planRooms([...box, wall(0, 0, 1, 1)], plan)
  assert.deepEqual(diagonal.rooms.map(r => r.area), [240000, 240000])
})

test("open outlines are excluded and disconnected inner rooms only count once", () => {
  const open = planRooms(box.slice(1), plan)
  assert.equal(open.open, true)
  assert.equal(open.total, 0)
  const partial = planRooms([...box, wall(0.5, 0.3, 0.5, 1)], plan)
  assert.equal(partial.total, 480000)
  assert.ok(partial.open)
  const nested = planRooms([...box, ...rectangle(0.25, 0.75)], plan)
  assert.equal(nested.total, 480000)
  assert.deepEqual(nested.rooms.map(r => r.area), [360000, 120000])
  assert.equal(nested.rooms[0].rings.length, 2)
  const { x, y } = nested.rooms[0].label
  assert.ok(x < 150 || x > 450 || y < 200 || y > 600)
})

test("dense plans have bounded face processing", () => {
  const lines = Array.from({ length: 100 }, (_, i) => (i + 1) / 101)
  assert.equal(planRooms(lines.flatMap(x => [wall(x, 0, x, 1), wall(0, x, 1, x)]), plan), null)
})

test("traces support concave outlines, reject crossings, repeats and out-of-bounds points", () => {
  close(outlineRoom(triangle, plan).area, 240000)
  const points = [...triangle, { x: 0.5, y: 0.5 }, { x: 0, y: 1 }]
  close(outlineRoom(points, plan).area, 360000)
  close(outlineRoom([...points].reverse(), plan).area, 360000)
  for (const invalid of [[], [null, null, null], [...points, points[0]], [...triangle, { x: 3, y: 1 }],
    [points[0], points[2], points[1], points[4]], Array(cornerLimit + 1).fill(points[0])]) {
    assert.equal(outlineRoom(invalid, plan), null)
  }
})

test("precise sizes, units and manual traces survive a full save and restore", async () => {
  const item = placeItem(plan, newItem("sofa"), { x: 0.5, y: 0.5 })
  const base = measured(furnitureSize(plan, item).width, metric)
  const resized = { ...item, scale: furniturePercent(2.05, base) }
  assert.equal(furniturePercent(0, base), null)
  assert.equal(furniturePercent(2.1 * base, base), null)
  for (const scale of [metric, { ...metric, unit: "ft" }, null]) {
    const file = saveFloorPlan(plan, box, [resized], scale, [triangle])
    const restored = await readFloorPlan(file)
    assert.deepEqual(restored.calibration ?? null, scale)
    assert.deepEqual(restored.outlines, [triangle])
    close(measured(furnitureSize(restored, restored.furniture[0]).width, metric), 2.05)
    assert.deepEqual(restored.furniture, [resized])
  }
  const onlyScale = await readFloorPlan(saveFloorPlan(plan, box, [], metric))
  assert.deepEqual(onlyScale.calibration, metric)
})

test("scale, traces and geometry share undo and redo without recalibrating moved walls", () => {
  const original = startHistory(box)
  const calibrated = editHistory(original, { calibration: metric })
  const traced = editHistory(calibrated, { outlines: [triangle] })
  const moved = editHistory(traced, { walls: rectangle(0.1, 0.9) })
  assert.equal(moved.calibration, metric)
  const back = editHistory(editHistory(moved, { type: "undo" }), { type: "undo" })
  assert.deepEqual(back.outlines, [])
  assert.equal(back.walls, box)
  assert.equal(editHistory(back, { type: "undo" }).calibration, null)
  assert.deepEqual(editHistory(back, { type: "redo" }).outlines, [triangle])
})

test("invalid calibration and malformed traces cannot be imported", async () => {
  const base = JSON.parse(await saveFloorPlan(plan, box, [], metric).text())
  for (const patch of [{ calibration: { ...metric, unit: "yd" } }, { calibration: { ...metric, metersPerPixel: -1 } },
    { calibration: {} }, { outlines: [[{}]] }, { outlines: Array(outlineLimit + 1).fill(triangle) }]) {
    await assert.rejects(readFloorPlan(new Blob([JSON.stringify({ ...base, ...patch })])), /valid Bluaxoon/)
  }
})
