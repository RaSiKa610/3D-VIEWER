import test from "node:test"
import assert from "node:assert/strict"
import { saveKitchen, readKitchens, importKitchen } from "../src/components/kitchenPreset.js"
import { placement } from "../src/components/kitchenLayout.js"
import { newItem, itemLimit, itemScale } from "../src/components/furniture.js"
import { startBuilding, editBuilding } from "../src/components/building.js"
import { readFloorPlan, saveBuilding, samplePlan } from "../src/components/floorEditing.js"

const scale = { metersPerPixel: 0.01, unit: "m" }
const plan = { imageWidth: 1000, imageHeight: 600, calibration: scale }
const units = [
  { ...newItem("drawers"), upper: "microwave", span: 132, color: "#ffa565", worktop: "slate",
    finish: "wood", x: 0.4, y: 0.4, rotation: 45, scale: 150.5 },
  { ...newItem("stove"), x: 0.55, y: 0.4, rotation: 270, scale: 75 },
]
const chair = { ...newItem("chair"), x: 0.25, y: 0.2 }
const target = { plan: { imageWidth: 1200, imageHeight: 1800 }, walls: [], items: [chair],
  scale: { metersPerPixel: 0.005, unit: "ft" } }
const point = { x: 0.5, y: 0.5 }
const file = () => saveKitchen(plan, [], [...units, chair], scale)
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, a + " vs " + b)

test("a compact kitchen preset contains only the selected floor's units and scale", async () => {
  const saved = saveKitchen({ ...plan, previewPng: "private" }, samplePlan.walls,
    [...units, { ...chair, owner: "private" }], scale)
  assert.ok(saved.size < 1024)
  assert.doesNotMatch(await saved.text(), /private|chair|walls|previewPng/)
  const [source] = await readKitchens(saved)
  assert.deepEqual(source.furniture, units)
  assert.throws(() => saveKitchen(plan, [], [chair], scale), /at least one/)
})

test("rotation preserves calibrated measurements, individual sizes and spacing on a portrait drawing", async () => {
  const [source] = await readKitchens(file())
  const tool = importKitchen(source,target)
  assert.equal(tool.preset.adjusted,false)
  assert.ok(tool.preset.measured)
  const { pieces, error } = placement({ ...tool, rotation: 90 },point,target)
  assert.equal(error,undefined)
  assert.deepEqual(pieces.map(p => p.rotation), [135,0])
  assert.equal(pieces[0].upper, "microwave")
  assert.equal(pieces[0].worktop, "slate")
  assert.equal(pieces[0].span, 132)
  close(pieces[0].x,pieces[1].x)
  close((pieces[1].y-pieces[0].y)*1800*0.005,1.5)
  pieces.forEach((p,i) => close(itemScale(target.plan,p)*0.005,itemScale(plan,units[i])*0.01))
  for (const scale of [tool.preset.min,tool.preset.max]) {
    const resized = placement({ ...tool, scale },point,target).pieces
    close(resized[0].scale/resized[1].scale,units[0].scale/units[1].scale)
    close((resized[1].x-resized[0].x)*1200*0.005,1.5*scale/100)
  }
})

test("a blocked preview never adds a partial kitchen, and a single undo reverts the import", async () => {
  const tool = importKitchen((await readKitchens(file()))[0],target)
  const { pieces } = placement(tool,point,target)
  const blocked = placement(tool,point,{ ...target, items: [pieces[1]] })
  assert.ok(blocked.error)
  const state = startBuilding({ ...target.plan, furniture: target.items, walls: [] })
  const merged = editBuilding(state,{ furniture: [...state.furniture,...pieces] })
  assert.deepEqual(editBuilding(merged,{ type: "undo" }).furniture,[chair])
  const restored = await readFloorPlan(saveBuilding(target.plan,merged))
  assert.deepEqual(restored.furniture,[chair,...pieces])
  assert.throws(() => importKitchen(toolSource(), { ...target, items: Array(itemLimit-1).fill(chair) }), /slots/)
})

function toolSource() {
  return { ...plan, furniture: units, referenceScale: 200 }
}

test("full plans supply only kitchen floors, including designs saved before presets", async () => {
  const level = { walls: [], furniture: [chair] }
  const house = { ...plan, levels: [level,{ ...level, furniture: [chair,...units] }, { ...level, furniture: [units[1]] }] }
  const sources = await readKitchens(saveBuilding(house,startBuilding(house)))
  assert.deepEqual(sources.map(s => s.floor), [2,3])
  assert.deepEqual(sources[0].furniture,units)
  assert.deepEqual(sources[1].furniture,[units[1]])
  const single = saveBuilding(plan,startBuilding({ ...plan, ...house.levels[1] }))
  assert.deepEqual((await readKitchens(single))[0].furniture,units)
  await assert.rejects(readKitchens(saveBuilding(plan,startBuilding({ ...plan,...level }))),/no kitchen/)
})

test("uncalibrated drawings get an estimate and extreme scale changes are disclosed", () => {
  assert.equal(importKitchen(toolSource(),{ ...target, scale: null }).preset.measured,false)
  const tool = importKitchen(toolSource(),{ ...target, scale: { metersPerPixel: 0.00001, unit: "m" } })
  assert.ok(tool.preset.adjusted)
  assert.equal(tool.preset.max,100)
})

test("reject oversized, malformed and non-kitchen presets", async () => {
  const good = JSON.parse(await file().text())
  for (const patch of [{ version: 2 }, { type: "other" }, { furniture: [chair] }, { furniture: [] },
    { furniture: [{ ...units[0], upper: "invalid" }] }, { calibration: {} }, { referenceScale: 0 },
    { imageWidth: -1 }, { furniture: Array(itemLimit+1).fill(units[1]) }]) {
    await assert.rejects(readKitchens(new Blob([JSON.stringify({ ...good, ...patch })])), /valid Bluaxoon/)
  }
  await assert.rejects(readKitchens(new Blob(["not JSON"])), /valid Bluaxoon/)
  await assert.rejects(readKitchens({size: 15*1024*1024, text: () => file().text()}), /valid Bluaxoon/)
})
