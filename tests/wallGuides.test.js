import test from "node:test"
import assert from "node:assert/strict"
import { pointGuides, wallReferences, moveGuides } from "../src/components/wallGuides.js"
import { dragWall, wallLength } from "../src/components/floorEditing.js"
import { dimension } from "../src/components/planMeasurements.js"

const plan = { imageWidth: 1000, imageHeight: 500 }
const wall = { x1: 0.1, y1: 0.2, x2: 0.5, y2: 0.2, thickness: 0.02 }
const refs = wallReferences(plan, [wall])
const p = (x, y) => ({ x: x / 1000, y: y / 500 })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " vs " + b)

test("parallel walls match lengths, share remote endpoint alignment and show calibrated distances", () => {
  const start = pointGuides(refs, p(104, 330), 10)
  near(start.end.x, 100)
  assert.equal(start.lines.length, 1)
  const next = pointGuides(refs, p(495, 334), 10, start.point)
  assert.equal(next.relation, "Parallel")
  assert.ok(next.equal)
  assert.deepEqual(next.end, { x: 500, y: 330 })
  assert.deepEqual(next.lines, [[{ x: 500, y: 100 }, next.end]])
  assert.equal(dimension(next.length, null), "400 px")
  assert.equal(dimension(next.length, { unit: "m", metersPerPixel: 0.01 }), "4.00 m")
  assert.equal(dimension(next.length, { unit: "ft", metersPerPixel: 0.01 }), "13.12 ft")
})

test("vertical lines track a matching height even with different start points", () => {
  const vertical = { ...wall, x2: 0.1, y2: 0.8 }
  const result = pointGuides(wallReferences(plan, [vertical]), p(451, 404), 10, p(450, 210))
  assert.equal(result.relation, "Parallel")
  assert.equal(result.equal, false)
  near(result.length, 190)
  assert.deepEqual(result.end, { x: 450, y: 400 })
  assert.equal(result.lines.length, 1)
})

test("perpendicular and reversed parallel directions respect the rectangular drawing's pixel scale", () => {
  const diagonal = { ...wall, x2: 0.3, y2: 0.4 }
  const angled = wallReferences(plan, [diagonal])
  const right = pointGuides(angled, p(205, 401), 10, p(300, 200))
  assert.equal(right.relation, "Perpendicular")
  near((right.end.x - 300) * 200 + (right.end.y - 200) * 100, 0)
  const parallel = pointGuides(angled, p(601, 248), 10, p(800, 350))
  assert.equal(parallel.relation, "Parallel")
  assert.equal(parallel.equal, true)
  near(parallel.end.x, 600)
  near(parallel.end.y, 250)
})

test("a right angle at a wall midpoint takes priority over a remote parallel wall", () => {
  const other = { ...wall, x1: 0.8, x2: 0.8, y2: 0.9 }
  const right = pointGuides(wallReferences(plan, [other, wall]), p(304, 352), 10, p(300, 100))
  assert.equal(right.relation, "Perpendicular")
  near(right.end.x, 300)
  assert.deepEqual(right.reference, [{ x: 100, y: 100 }, { x: 500, y: 100 }])
})

test("exact joins supersede inferred directions, and zero tolerance allows free drawing", () => {
  const corner = { ...wall, x1: 0.503, y1: 0.606, x2: 0.8, y2: 0.8 }
  const joined = pointGuides(wallReferences(plan, [wall, corner]), p(501, 301), 10, p(100, 300))
  assert.deepEqual(joined.point, p(503, 303))
  assert.equal(joined.relation, undefined)
  const free = pointGuides(refs, p(495, 334), 0, p(100, 330))
  assert.deepEqual(free.point, p(495, 334))
  assert.deepEqual(free.lines, [])
  assert.equal(free.relation, undefined)
  const off = pointGuides(refs, p(450, 347), 10, p(100, 330))
  assert.equal(off.relation, undefined)
  const hit = pointGuides(refs, p(304, 103), 10, p(300, 360))
  assert.equal(hit.relation, "Perpendicular")
  near(hit.end.y, 100)
})

test("moving a whole wall snaps either end, preserving length and joined corners", () => {
  const other = { ...wall, x1: 0.7, y1: 0.7, x2: 0.85, y2: 0.7 }
  const joined = { ...wall, x1: 0.5, y2: 0.4 }
  const walls = [wall, other, joined]
  const from = p(200, 100)
  const movement = moveGuides(wallReferences(plan, walls, wall), from, p(399, 240), 10)
  assert.equal(movement.lines.length, 1)
  const [moved, , neighbor] = dragWall(walls, 0, 0, from, movement.point, plan, 10, true)
  near(moved.x2, 0.7)
  near(neighbor.x1, moved.x2)
  near(neighbor.y1, moved.y2)
  near(wallLength(moved, plan), wallLength(wall, plan))
})
