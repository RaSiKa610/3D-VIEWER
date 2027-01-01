import test from "node:test"
import assert from "node:assert/strict"
import { blueprintError, detectBlueprint } from "../src/components/blueprintUpload.js"
import { fitBlueprint, referenceFloor } from "../src/components/blueprintFit.js"
import { startBuilding, editBuilding, floorLimit } from "../src/components/building.js"
import { readFloorPlan, saveBuilding } from "../src/components/floorEditing.js"
import { defaultStair } from "../src/components/stairs.js"

const wall = (x1, y1, x2, y2) => ({ x1, y1, x2, y2, thickness: 0.01 })
const plan = {
  imageWidth: 1000, imageHeight: 500, source: { name: "private-first.png" }, previewPng: "private-preview",
  walls: [wall(0.1, 0.1, 0.9, 0.1), wall(0.9, 0.1, 0.9, 0.9)],
  calibration: { metersPerPixel: 0.02, unit: "m" },
}
const scan = {
  imageWidth: 2000, imageHeight: 1500, source: { name: "private-next.jpg" },
  walls: [wall(0.2, 0.3, 0.8, 0.3), wall(0.8, 0.3, 0.8, 0.7)],
}
const fit = fitBlueprint(plan, scan, plan.walls, { mode: "walls" })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " vs " + b)
const apply = (state, index, data = fit) => editBuilding(state, { type: "importBlueprint", index, fit: data })

test("fit walls accounts for margins and resolution without changing building calibration", () => {
  assert.equal(fit.outside, false)
  fit.walls.forEach((w, i) => {
    for (const key of ["x1", "x2", "y1", "y2"]) close(w[key], plan.walls[i][key])
    close(w.thickness, 0.01 * 4 / 3)
  })
  assert.equal(referenceFloor([{ walls: [] }, plan, { walls: [] }], 3), 1)
  assert.equal(referenceFloor([plan], 0), 0)
  assert.equal(referenceFloor([{ walls: [] }], 1), -1)
})

test("image matrix matches wall geometry for every rotation and manual translation", () => {
  for (const turn of [0, 1, 2, 3]) {
    const data = fitBlueprint(plan, scan, [], { mode: "page", turn, x: -3, y: 5, scale: 80 })
    const [a, b, c, d, x, y] = data.blueprint.transform.slice(7, -1).split(" ").map(Number)
    assert.equal(data.outside, false)
    for (const [i, w] of data.walls.entries()) {
      for (const end of [1, 2]) {
        const u = scan.walls[i]["x" + end] * scan.imageWidth
        const v = scan.walls[i]["y" + end] * scan.imageHeight
        close(w["x" + end] * 1000, a * u + c * v + x)
        close(w["y" + end] * 500, b * u + d * v + y)
      }
    }
    close(Math.hypot(a, b), Math.hypot(c, d))
    close(a * c + b * d, 0)
  }
})

test("new floors retain independent sources across editing, switching, undo, redo and removal", () => {
  const first = startBuilding(plan)
  let state = apply(first, 1)
  assert.equal(state.active, 1)
  assert.equal(state.calibration, plan.calibration)
  assert.equal(state.levels[0], first.levels[0])
  assert.equal(state.blueprint.source, scan.source)
  assert.equal(state.past.length, 1)
  state = editBuilding(state, { type: "undo" })
  assert.equal(state.blueprint.source, plan.source)
  assert.equal(state.levels.length, 1)
  state = editBuilding(state, { type: "redo" })
  state = editBuilding(state, { walls: state.walls.slice(1) })
  assert.equal(state.blueprint.source, scan.source)
  assert.equal(editBuilding(state, { type: "switch", index: 0 }).blueprint.previewPng, plan.previewPng)
  assert.equal(editBuilding(state, { type: "removeFloor" }).blueprint.source, plan.source)
  assert.equal(editBuilding(state, { type: "blank" }).blueprint, null)
})

test("replacing a layout preserves stairs, lights and furniture and can be undone in one step", () => {
  const initial = startBuilding({ ...plan, levels: [{ ...plan, stair: defaultStair, furniture: [{}],
    outlines: [[]], surfaces: { rooms: [{}] } }, {}] })
  const changed = apply(initial, 0)
  assert.equal(changed.levels.length, 2)
  assert.equal(changed.levels[1], initial.levels[1])
  assert.equal(changed.stair, initial.stair)
  assert.equal(changed.lighting, initial.lighting)
  assert.equal(changed.furniture, initial.furniture)
  assert.deepEqual(changed.outlines, [])
  assert.deepEqual(changed.surfaces.rooms, [])
  assert.equal(editBuilding(changed, { type: "undo" }).levels, initial.levels)
})

test("outside walls, invalid destinations and excess floors never overwrite a floor", () => {
  let state = startBuilding(plan)
  const outside = fitBlueprint(plan, scan, plan.walls, { mode: "walls", x: 25 })
  assert.ok(outside.outside)
  assert.equal(apply(state, 0, outside), state)
  assert.equal(apply(state, 2), state)
  for (let i = 1; i < floorLimit; i++) state = apply(state, i)
  assert.equal(apply(state, floorLimit), state)
  assert.equal(apply(state, 0), state)
  assert.notEqual(apply(state, state.active), state)
})

test("aligned walls survive saving and reopening without file names, transforms or previews", async () => {
  for (const index of [0, 1]) {
    const state = apply(startBuilding(plan), index)
    const file = saveBuilding(plan, state)
    assert.doesNotMatch(await file.text(), /private-|blueprint|transform|previewPng|source/)
    const restored = startBuilding(await readFloorPlan(file))
    assert.equal(restored.active, index)
    assert.deepEqual(restored.calibration, plan.calibration)
    assert.equal(restored.blueprint, null)
    for (const [i, w] of restored.walls.entries()) close(w.x1, fit.walls[i].x1)
  }
})

test("compact uploads request just the geometry, reject bad responses and respect cancellation", async t => {
  const file = new File(["drawing"], "first.PNG")
  assert.match(blueprintError({ name: "plan.pdf" }), /PNG/)
  assert.match(blueprintError({ name: "plan.jpg", size: 16 * 1024 * 1024 }), /15 MiB/)
  const controller = new AbortController()
  const { signal } = controller
  let result = scan
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/upload-floorplan?preview=0")
    assert.equal(options.body.get("image").name, file.name)
    assert.equal(options.signal, signal)
    signal.throwIfAborted()
    return Response.json(result)
  })
  const data = await detectBlueprint(file, signal, false)
  assert.deepEqual(data.walls, scan.walls)
  assert.equal(data.source, file)
  result = { ...scan, walls: [wall(0, 0, 1.2, 1)] }
  await assert.rejects(detectBlueprint(file, signal, false), /unexpected response/)
  controller.abort()
  await assert.rejects(detectBlueprint(file, signal, false), { name: "AbortError" })
})
