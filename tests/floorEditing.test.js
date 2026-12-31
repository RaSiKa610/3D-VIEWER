import test from "node:test"
import assert from "node:assert/strict"
import { dragWall, snapPoint, editHistory, startHistory, readFloorPlan, saveFloorPlan,
  samplePlan, wallLength } from "../src/components/floorEditing.js"
import { planGeometry } from "../src/components/planGeometry.js"

const plan = { imageWidth: 1000, imageHeight: 500 }
const wall = { x1: 0.1, y1: 0.2, x2: 0.5, y2: 0.2, thickness: 0.02 }
const corner = { ...wall, x1: 0.5, y2: 0.8 }
const from = { x: 0.5, y: 0.2 }
const to = { x: 0.65, y: 0.3 }
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8)

test("snapping uses image pixels on unequal axes and projects onto diagonal segments", () => {
  assert.deepEqual(snapPoint({ x: 0.5, y: 0.218 }, plan, [wall], 10), from)
  assert.deepEqual(snapPoint({ x: 0.518, y: 0.2 }, plan, [wall], 10), { x: 0.518, y: 0.2 })
  assert.deepEqual(snapPoint({ x: 0.18, y: 0.21 }, plan, [], 10, from), { x: 0.18, y: 0.2 })
  const p = snapPoint({ x: 0.3, y: 0.62 }, plan, [{ ...wall, y2: 1 }], 10)
  close(p.x, 0.305)
  close(p.y, 0.61)
  assert.deepEqual(snapPoint({ x: -1, y: 3 }, plan, [], 0), { x: 0, y: 1 })
})

test("dragging a joined endpoint updates its neighbour, with an option to detach", () => {
  const walls = [wall, corner]
  const [a, b] = dragWall(walls, 0, 2, from, to, plan, 10)
  assert.deepEqual(a, { ...wall, x2: to.x, y2: to.y })
  assert.deepEqual(b, { ...corner, x1: to.x, y1: to.y })
  assert.equal(dragWall(walls, 0, 2, from, to, plan, 0)[1], corner)
  assert.equal(dragWall(walls, 0, 2, from, { x: 0.1, y: 0.2 }, plan, 0), walls)
  assert.equal(wall.x2, 0.5)
  assert.equal(corner.x1, 0.5)
})

test("moving an entire wall stays inside the drawing and preserves length", () => {
  const [a, b] = dragWall([wall, corner], 0, 0, from, { x: 2, y: -1 }, plan, 10)
  close(a.x2, 1)
  close(a.y2, 0)
  close(a.x2, b.x1)
  close(a.y2, b.y1)
  close(wallLength(a, plan), wallLength(wall, plan))
})

test("3D openings preserve the wall span, include a lintel and add a sill for windows", () => {
  const { boxes } = planGeometry(["door", "window"].map(kind => ({
    ...wall, height: 0.1, opening: { kind, center: 0.6, width: 0.2 },
  })), 1000, 500)
  assert.equal(boxes.length, 7)
  const [left, right, lintel] = boxes
  close(left.length + right.length + lintel.length, 200)
  close(lintel.length, 40)
  close(lintel.x, 170)
  close(lintel.y, 45)
  close(lintel.height, 10)
  close(left.height, 50)
  close(boxes.at(-1).height, 17.5)
  close(boxes.at(-1).y, 8.75)
  assert.deepEqual(boxes.map(b => b.index), [0, 0, 0, 1, 1, 1, 1])
  assert.deepEqual(planGeometry([], 800, 400).boxes, [])
})

test("one gesture produces one history entry and a new edit clears redo", () => {
  const start = startHistory([wall]), gesture = Symbol()
  let state = editHistory(start, { walls: [wall, corner], gesture })
  state = editHistory(state, { walls: [corner], gesture })
  const undo = editHistory(state, { type: "undo" })
  assert.equal(undo.walls, start.walls)
  assert.equal(editHistory(undo, { type: "redo" }).walls, state.walls)
  assert.equal(editHistory(undo, { walls: [] }).future.length, 0)
  for (let i = 0; i < 75; i++) state = editHistory(state, { walls: [wall] })
  assert.equal(state.past.length, 50)
})

test("floor projects reopen with the same geometry and exclude image data", async () => {
  const source = { ...samplePlan, source: "private", previewPng: "private" }
  const file = saveFloorPlan(source, source.walls)
  assert.ok(!(await file.text()).includes("private"))
  const read = await readFloorPlan(file)
  const geometry = p => planGeometry(p.walls, p.imageWidth, p.imageHeight)
  assert.deepEqual(geometry(read), geometry(source))
  assert.deepEqual((await readFloorPlan(saveFloorPlan(plan, []))).walls, [])
})

test("invalid geometry and incompatible saved files are rejected", async () => {
  for (const patch of [{ x2: -1 }, { height: 12 }, { x1: wall.x2 }, { thickness: 0 },
    { opening: { kind: "door", width: 0.7, center: 0.1 } }, { opening: { kind: "other", width: 0.5, center: 0.6 } }]) {
    await assert.rejects(readFloorPlan(saveFloorPlan(plan, [{ ...wall, ...patch }])), /valid Bluaxoon/)
  }
  await assert.rejects(readFloorPlan(new Blob(["{}"])), /valid Bluaxoon/)
  await assert.rejects(readFloorPlan(new Blob(["invalid"])), /valid Bluaxoon/)
})
