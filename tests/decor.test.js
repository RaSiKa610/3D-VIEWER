import test from "node:test"
import assert from "node:assert/strict"
import { Scene } from "three"
import { samplePlan as plan, readFloorPlan, saveBuilding } from "../src/components/floorEditing.js"
import { startBuilding, editBuilding } from "../src/components/building.js"
import { decor,fitDecor } from "../src/components/decor.js"
import { furnitureBoxes, newItem, readFurniture } from "../src/components/furniture.js"
import { createFurnitureMeshes } from "../src/components/furnitureMeshes.js"
import { placement } from "../src/components/kitchenLayout.js"
import { connectLamp,defaultLighting } from "../src/components/floorLighting.js"
import { openingParts } from "../src/components/openingParts.js"
import { planGeometry } from "../src/components/planGeometry.js"

const {walls} = plan
const context = { plan,walls,items:[] }
const windowPoint = { x:0.325,y:0.15 }
const artPoint = { x:0.725,y:0.15 }
const place = (kind,point) => placement({ ...newItem(kind),scale:60 },point,context)
const [curtains] = place("curtains",windowPoint).pieces
const [print] = place("landscapeArt",artPoint).pieces
const [mirror] = place("mirror",{...artPoint,y:0.09}).pieces

test("wall mounts face the selected side and exclude openings and duplicate mounts", () => {
  assert.equal(print.rotation,0)
  assert.equal(mirror.rotation,180)
  assert.ok(mirror.y < walls[1].y1 && print.y > walls[1].y1)
  assert.ok(place("mirror",windowPoint).error)
  assert.ok(place("curtains",artPoint).error)
  assert.ok(place("curtains",{x:0.325,y:0.86}).error)
  assert.ok(placement(print,artPoint,{ ...context,items:[print] }).error)
  const diagonal = fitDecor(print,plan,[{ ...walls[1],x1:0.1,x2:0.9,y1:0.1,y2:0.9 }],{ ...print.anchor,wall:0 })
  assert.ok(Math.abs(diagonal.fit.angle-Math.atan2(700,1000)) < 1e-8)
})

test("curtains fit the opening, close symmetrically and follow window edits", () => {
  assert.ok(curtains.fit.width*0.6 > 450*0.42)
  const frame = planGeometry(walls,plan.imageWidth,plan.imageHeight).openings[0]
  const sill = Math.max(...openingParts([frame]).map(p => p.z + p.depth/2))
  assert.ok(furnitureBoxes([curtains],plan).every(p => p.z - p.thickness/2 > sill))
  const gap = open => Math.min(...furnitureBoxes([{ ...curtains,open }],plan)
    .filter(p => p.shape === "pleat").map(p => Math.abs(p.x-162.5)-p.length/2))
  assert.ok(gap(100)>30)
  assert.ok(gap(0)<=0)
  const state = startBuilding({ ...plan,furniture:[curtains] })
  const changed = editBuilding(state,{walls:walls.map((w,i) => i ? w :
    { ...w, opening:{ ...w.opening,center:0.75,width:0.2 } })})
  assert.equal(changed.furniture[0].anchor.t,0.75)
  assert.ok(changed.furniture[0].fit.width < curtains.fit.width)
  const removed = editBuilding(changed,{walls:walls.map((w,i) => i ? w : { ...w,opening:null })})
  assert.deepEqual(removed.furniture,[])
  assert.deepEqual(editBuilding(removed,{type:"undo"}).furniture,changed.furniture)
})

test("deleting a wall preserves other frames and lamp links through save, restore and undo", async () => {
  const furniture = [curtains,print,{ ...newItem("floorLamp"),x:0.3,y:0.4 }]
  const state = startBuilding({ ...plan,furniture,lighting:connectLamp(defaultLighting,furniture,2) })
  const next = editBuilding(state,{walls:walls.slice(1)})
  assert.equal(next.furniture[0].anchor.wall,0)
  assert.equal(next.lighting.lights[0].item,1)
  const saved = saveBuilding(plan,editBuilding(next,{type:"duplicate"}))
  assert.ok(!(await saved.text()).includes('"fit"'))
  const restored = await readFloorPlan(saved)
  assert.deepEqual(restored.furniture,next.furniture)
  assert.deepEqual(restored.lighting,next.lighting)
  assert.deepEqual(editBuilding(next,{type:"undo"}).furniture,furniture)
})

test("saved decor rejects invalid anchors and styles and ignores derived geometry", () => {
  for (const patch of [{open:200},{accent:"white"},{anchor:null},{anchor:{...curtains.anchor,wall:20}}]) {
    assert.throws(() => readFurniture([{ ...curtains,...patch }],plan))
  }
  assert.throws(() => readFurniture([{ ...print,elevation:-1 }],plan))
  assert.deepEqual(readFurniture([{ ...print,fit:{width:1e10} }],plan),[print])
})

test("decor shares instanced geometry and releases all meshes", () => {
  const items = Object.keys(decor).map(kind => ({...newItem(kind),x:0.5,y:0.5}))
  const scene = new Scene()
  const pool = createFurnitureMeshes(scene)
  const meshes = pool.update(furnitureBoxes(items,plan))
  assert.ok(meshes.length < 15)
  for(const m of meshes) {
    assert.ok(m.instanceMatrix.array.every(Number.isFinite))
    assert.ok(m.instanceColor.array.every(Number.isFinite))
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite))
  }
  pool.dispose()
  assert.equal(scene.children.length,0)
})
