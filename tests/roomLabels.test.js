import test from "node:test"
import assert from "node:assert/strict"
import { samplePlan, saveBuilding, readFloorPlan } from "../src/components/floorEditing.js"
import { startBuilding, editBuilding } from "../src/components/building.js"
import { planRooms } from "../src/components/planRooms.js"
import { sampleFurniture } from "../src/components/furniture.js"
import { positionRoomTags, renameRoom, roomLabels } from "../src/components/roomLabels.js"

const plan = samplePlan
const { rooms } = planRooms(plan.walls, plan)
const labels = (names = [], furniture = sampleFurniture, scale = null) =>
  roomLabels(rooms, furniture, names, plan, scale)

test("furniture suggests names only in its room and blank rooms retain numbered labels", () => {
  assert.deepEqual(labels().map(r => r.name), ["Living Room", "Bedroom", "Office"])
  assert.deepEqual(labels([], []).map(r => r.name), ["Room 1", "Room 2", "Room 3"])
  assert.equal(labels([], [sampleFurniture[3]])[0].name, "Dining Room")
  assert.equal(labels([], [{ kind: "bed", x: 0, y: 0 }])[0].name, "Room 1")
  const beds = sampleFurniture.map(item => ({ ...item, kind: "bed" }))
  assert.deepEqual(labels([], beds).map(r => r.name), ["Bedroom", "Bedroom 2", "Bedroom 3"])
})

test("dimensions and area follow the plan scale and respect inner holes", () => {
  const outer = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }, { x: 0, y: 80 }]
  const inner = outer.map(p => ({ x: p.x / 2 + 25, y: p.y / 2 + 20 }))
  const [row] = roomLabels([{ rings: [outer, inner], area: 6000 }], [{ x: 0.05, y: 40 / 700, kind: "bed" }],
    [], plan, { metersPerPixel: 0.3048, unit: "ft" })
  assert.equal(row.size, "100.00 ft × 80.00 ft")
  assert.equal(row.area, "6000.00 ft²")
  assert.equal(row.name, "Room 1")
  assert.equal(labels()[0].size, "450 px × 530 px")
  assert.equal(labels()[0].area, "238500 px²")
  assert.equal(labels([], [], { metersPerPixel: 0.012, unit: "m" })[0].area, "34.344 m²")
})

test("manual names follow the room anchor across reordering and reset to automatic", () => {
  const names = renameRoom([], labels()[1], plan, "  Studio  ")
  assert.equal(labels(names, [])[1].name, "Studio")
  assert.equal(roomLabels([rooms[1], rooms[0]], [], names, plan)[0].name, "Studio")
  assert.equal(roomLabels([rooms[0]], [], names, plan)[0].name, "Room 1")
  assert.equal(labels(renameRoom(names, labels(names)[1], plan, ""))[1].name, "Bedroom")
})

test("names persist on single and multiple floors, undo independently and clear on blueprint replacement", async () => {
  const roomNames = renameRoom([], labels()[1], plan, "Guest room")
  const first = editBuilding(startBuilding(plan), { roomNames })
  const copy = editBuilding(first, { type: "duplicate" })
  const changed = editBuilding(copy, { roomNames: renameRoom(roomNames, labels(roomNames)[1], plan, "Library") })
  assert.equal(editBuilding(changed, { type: "switch", index: 0 }).roomNames[0].name, "Guest room")
  const imported = editBuilding(changed, { type: "importBlueprint", index: 1, fit: { walls: plan.walls } })
  assert.deepEqual(imported.roomNames, [])
  const undo = editBuilding(imported, { type: "undo" })
  assert.equal(undo.roomNames[0].name, "Library")
  assert.deepEqual(editBuilding(undo, { type: "redo" }).roomNames, [])
  for (const state of [first, changed]) {
    const restored = startBuilding(await readFloorPlan(saveBuilding(plan, state)))
    assert.deepEqual(restored.levels.map(l => l.roomNames), state.levels.map(l => l.roomNames))
  }
})

test("reject invalid saved room anchors and names", async () => {
  const file = JSON.parse(await saveBuilding(plan, startBuilding(plan)).text())
  const pin = { x: 0.2, y: 0.2, name: "Office" }
  for (const patch of [{ x: 2 }, { y: null }, { name: " " }, { name: 2 }, { name: "a".repeat(41) }]) {
    file.roomNames = [{ ...pin, ...patch }]
    await assert.rejects(readFloorPlan(new Blob([JSON.stringify(file)])))
  }
})

test("projection keeps selected labels visible and collapses or hides overlaps until zoomed", () => {
  const children = [100, 185, 187, 390].map(x => ({
    style: {}, dataset: { x, y: 80 }, classList: { toggle(key, value) { this[key] = value } },
  }))
  const host = { clientWidth: 400, clientHeight: 300, children }
  positionRoomTags(host, (x,y) => ({ x, y }))
  assert.deepEqual(children.map(t => t.hidden), [false, false, true, true])
  assert.equal(children[1].classList.compact, true)
  positionRoomTags(host, (x,y) => ({ x: x * 2 - 100, y }))
  assert.equal(children[1].classList.compact, false)
  positionRoomTags(host, () => null)
  assert.ok(children.every(t => t.hidden))
})
