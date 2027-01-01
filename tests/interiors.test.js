import test from "node:test"
import assert from "node:assert/strict"
import { Scene } from "three"
import { interiors, bedroomSets, livingSets, palettes, coordinateRoom } from "../src/components/interiors.js"
import { newItem, readFurniture, furnitureBoxes } from "../src/components/furniture.js"
import { createFurnitureMeshes } from "../src/components/furnitureMeshes.js"
import { placement } from "../src/components/kitchenLayout.js"
import { readFloorPlan, saveBuilding, samplePlan as plan } from "../src/components/floorEditing.js"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { roomAt } from "../src/components/planFinishes.js"
import { planRooms } from "../src/components/planRooms.js"
import { roomLabels } from "../src/components/roomLabels.js"
import { createWalkWorld } from "../src/components/walkWorld.js"

const rooms = planRooms(plan.walls,plan).rooms
const center = { x: 0.73, y: 0.7 }
const context = { plan, walls: [], items: [] }

test("each rotated set places as one undoable edit with independently movable pieces", () => {
  for (const layout of Object.keys({ ...bedroomSets, ...livingSets })) for (const rotation of [0,90,180,270]) {
    const { pieces, error } = placement({ layout, scale: 100, rotation }, center, context)
    assert.equal(error,undefined,layout)
    assert.deepEqual(readFurniture(pieces,plan), pieces)
    pieces.forEach((p,i) => {
      assert.equal(placement(p,p,{ ...context,items:pieces },i).error,undefined,layout + " " + p.kind)
    })
    const placed = editBuilding(startBuilding(plan), { furniture: pieces })
    const undone = editBuilding(placed,{ type: "undo" })
    assert.deepEqual(undone.furniture,[])
    assert.deepEqual(editBuilding(undone,{ type: "redo" }).furniture,pieces)
  }
})

test("finishes stay in one room, survive save and restore and undo together", async () => {
  const queen = { ...newItem("queen"), ...center }
  const table = { ...newItem("nightstand"), x: 0.83, y: 0.7 }
  const sofa = { ...newItem("lounge"), x: 0.3, y: 0.6 }
  const chair = { ...newItem("chair"), x: 0.9, y: 0.7 }
  const items = [queen,table,sofa,chair]
  const furniture = coordinateRoom(items,queen,rooms,plan,palettes.dusk)
  assert.equal(furniture[0].color,palettes.dusk.fabric)
  assert.equal(furniture[1].color,palettes.dusk.timber)
  assert.equal(furniture[2],sofa)
  assert.equal(furniture[3],chair)
  const rows = roomLabels(rooms,furniture,[],plan)
  assert.equal(rows[roomAt(rooms,730,490)].auto,"Bedroom")
  assert.equal(rows[roomAt(rooms,300,420)].auto,"Living Room")
  const styled = editBuilding(startBuilding({ ...plan, furniture: items }),{ furniture })
  const restored = await readFloorPlan(saveBuilding(plan,styled))
  assert.deepEqual(restored.furniture,furniture)
  assert.deepEqual(editBuilding(styled,{ type:"undo" }).furniture,items)
  assert.throws(() => readFurniture([{ ...queen,accent:"invalid" }],plan))
  assert.throws(() => readFurniture([{ ...queen,timber:4 }],plan))
})

test("rugs layer under furniture in either order and leave walking paths clear", () => {
  const rug = { ...newItem("rug"), ...center }
  const table = { ...newItem("lowTable"), ...center }
  for (const [a,b] of [[rug,table],[table,rug]]) {
    const occupied = { ...context, items:[b] }
    assert.equal(placement(a,center,occupied).error,undefined)
    assert.ok(placement(b,center,occupied).error)
  }
  assert.ok(placement(rug,{ x:0.58,y:0.71 },{ ...context,walls:plan.walls }).error)
  assert.ok(createWalkWorld({ ...plan, furniture:[rug],rooms }).clear(365,245))
  assert.equal(createWalkWorld({ ...plan, furniture:[rug,table],rooms }).clear(365,245),false)
})

test("all bedroom and living pieces share a bounded pool of valid mesh instances", () => {
  const items = Object.keys(interiors).map(kind => ({ ...newItem(kind), ...center }))
  const scene = new Scene()
  const pool = createFurnitureMeshes(scene)
  const meshes = pool.update(furnitureBoxes(items,plan))
  const profiles = new Set(Object.values(interiors).flatMap(d => d.parts.map(p => p.shape)))
  assert.equal(meshes.length,profiles.size)
  const counts = meshes.map(m => m.count)
  const doubled = pool.update(furnitureBoxes([...items,...items],plan))
  assert.deepEqual(doubled.map(m => m.count),counts.map(n => 2 * n))
  const [rug] = pool.update(furnitureBoxes([{ ...newItem("rug"), ...center }],plan))
  assert.ok(rug.material.polygonOffset && rug.material.polygonOffsetFactor < 0)
  for (const m of meshes) {
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
    assert.ok(m.instanceMatrix.array.every(Number.isFinite))
    assert.ok(m.instanceColor.array.every(Number.isFinite))
  }
  pool.dispose()
  assert.equal(scene.children.length,0)
})
