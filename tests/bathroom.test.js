import test from "node:test"
import assert from "node:assert/strict"
import { Scene } from "three"
import { bathroom, bathLayouts, bathStyles, hardware, styleBathroom } from "../src/components/bathroom.js"
import { newItem, itemParts, readFurniture, furnitureBoxes, itemCategory } from "../src/components/furniture.js"
import { createFurnitureMeshes } from "../src/components/furnitureMeshes.js"
import { placement } from "../src/components/kitchenLayout.js"
import { readFloorPlan, saveBuilding, samplePlan } from "../src/components/floorEditing.js"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { roomAt, plainPlan } from "../src/components/planFinishes.js"
import { planRooms } from "../src/components/planRooms.js"
import { roomLabels } from "../src/components/roomLabels.js"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { saveKitchen, readKitchens } from "../src/components/kitchenPreset.js"

const plan = samplePlan
const rooms = planRooms(plan.walls,plan).rooms
const center = { x: 0.73, y: 0.7 }
const index = roomAt(rooms,730,490)
const context = { plan, walls: plan.walls, items: [] }
const sink = { ...newItem("sink"), x: 0.3, y: 0.6 }
const vanity = { ...newItem("vanity"), ...center, rotation: 90 }
const shower = { ...newItem("shower"), x: 0.72, y: 0.3 }
const furniture = [sink, vanity, shower]

test("bathroom layouts rotate in a room without overlaps and place in one edit", () => {
  for (const layout of Object.keys(bathLayouts)) for (const rotation of [0,90,180,270]) {
    const { pieces, error } = placement({ layout, scale: 100, rotation }, center, context)
    assert.equal(error,undefined,layout)
    assert.deepEqual(readFurniture(pieces,plan), pieces)
    pieces.forEach((p,i) => {
      assert.equal(itemCategory(p.kind),"bathroom")
      assert.equal(placement(p,p,{ ...context,items:pieces },i).error,undefined)
    })
    const placed = editBuilding(startBuilding(plan), { furniture: pieces })
    assert.deepEqual(editBuilding(placed,{ type: "undo" }).furniture,[])
  }
})

test("fixtures snap, avoid doorways, respect furniture and block walkthroughs", () => {
  const snapped = placement(newItem("toilet"), { x: 0.72, y: 409/700 }, { ...context, tolerance: 8 })
  assert.ok(snapped.snapped)
  assert.ok(Math.abs(snapped.pieces[0].y * 700 - 404) < 1e-6)
  assert.match(placement(vanity, { x: 0.58, y: 0.71 },context).error,/doorway/)
  assert.ok(placement(shower,center,{ ...context, items:[vanity] }).error)
  const world = createWalkWorld({ ...plan, furniture, rooms })
  assert.equal(world.clear(365,245),false)
  assert.equal(world.clear(365,205),true)
})

test("room finishes stay inside the selected bathroom and undo together", async () => {
  const original = startBuilding({ ...plan, furniture })
  const edit = styleBathroom(bathStyles.lagoon,index,{ furniture, plan, rooms, surfaces: plainPlan })
  assert.equal(edit.furniture[0],sink)
  assert.equal(edit.furniture[2],shower)
  assert.equal(edit.furniture[1].metal,"brass")
  assert.equal(edit.surfaces.rooms.length,1)
  assert.equal(edit.surfaces.rooms[0].finish.kind,"tile")
  const styled = editBuilding(original,edit)
  const restored = await readFloorPlan(saveBuilding(plan,styled))
  assert.deepEqual(restored.furniture,edit.furniture)
  assert.deepEqual(restored.surfaces,edit.surfaces)
  const undone = editBuilding(styled,{ type:"undo" })
  assert.deepEqual(undone.furniture,furniture)
  assert.equal(undone.surfaces,plainPlan)
  assert.equal(styleBathroom(bathStyles.pearl,-1,{ furniture,plan,rooms,surfaces:plainPlan }),null)
})

test("bathroom names respect overrides and kitchen exports exclude all bathroom fixtures", async () => {
  const rows = roomLabels(rooms,furniture,[{ ...center, name: "Guest bath" }],plan)
  assert.equal(rows[roomAt(rooms,720,210)].auto,"Bathroom")
  assert.equal(rows[index].auto,"Bathroom 2")
  assert.equal(rows[index].name,"Guest bath")
  assert.equal(rows[roomAt(rooms,300,420)].auto,"Kitchen")
  const [source] = await readKitchens(saveKitchen(plan,plan.walls,furniture,null))
  assert.deepEqual(source.furniture,[sink])
  assert.throws(() => readFurniture([{ ...vanity,metal:"unknown" }],plan))
})

test("fixtures fit their footprints and share bounded geometry and glass material", () => {
  const items = Object.entries(bathroom).map(([kind,design]) => {
    const piece = { ...newItem(kind), ...center, metal: "black" }
    const parts = itemParts(piece)
    assert.ok(parts.some(p => p.color === hardware.black))
    for (const p of parts) {
      assert.ok(2*Math.abs(p.x) + p.width <= design.width + 1e-6,kind)
      assert.ok(2*Math.abs(p.z) + p.depth <= design.depth + 1e-6,kind)
      assert.ok(p.bottom >= 0 && p.bottom+p.height <= design.height + 1e-6,kind)
    }
    return piece
  })
  const scene = new Scene()
  const pool = createFurnitureMeshes(scene)
  const meshes = pool.update(furnitureBoxes(items,plan))
  assert.ok(meshes.length <= 8)
  assert.ok(meshes.reduce((sum,m) => sum + m.count * m.geometry.index.count/3,0) < 16000)
  for (const m of meshes) {
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
    assert.ok(m.instanceMatrix.array.every(Number.isFinite))
    assert.ok(m.instanceColor.array.every(Number.isFinite))
  }
  const screen = meshes.find(m => m.material.transparent)
  assert.equal(screen.material.depthWrite,false)
  assert.equal(screen.castShadow,false)
  pool.dispose()
  assert.equal(scene.children.length,0)
})
