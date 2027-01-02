import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { samplePlan, saveBuilding, readFloorPlan, parseFloorPlan } from "../src/components/floorEditing.js"
import { encodeTile, textureLimit } from "../src/components/floorTiles.js"
import { finishFor, floorTiles, paint, plainPlan, preset, styledWall } from "../src/components/planFinishes.js"
import { planGeometry } from "../src/components/planGeometry.js"
import { createPlanSurfaces, pickedWallSide } from "../src/components/planSurfaceMeshes.js"
import { texturePixels } from "../src/components/planTextures.js"

const tile = encodeTile(texturePixels("fan"),1.5)
const image = { kind:"custom", tile, color:"#ffffff", size:125, rotation:90 }
const fan = preset("fan")
const edit = (state, target, finish, all) => editBuilding(state,paint(target,finish,state,all))
const lookup = (state, side) => finishFor("wall:0:" + side,state.walls,state.surfaces,new Map())

test("individual faces inherit the wall base and reset independently, including undo", () => {
  const base = edit(startBuilding(samplePlan),"wall:0",preset("slats"))
  const first = edit(base,"wall:0:sideA",image)
  assert.equal(lookup(first,"sideB").kind,"slats")
  const second = edit(first,"wall:0:sideB",fan)
  assert.equal(lookup(second,"sideA"),image)
  assert.equal(second.walls[0].opening,base.walls[0].opening)
  const reset = edit(second,"wall:0:sideA",null)
  assert.equal(lookup(reset,"sideA").kind,"slats")
  assert.equal(lookup(reset,"sideB"),fan)
  assert.equal(lookup(editBuilding(reset,{type:"undo"}),"sideA"),image)
  const both = edit(second,"wall:0",preset("stripes"))
  assert.equal(lookup(both,"sideA").kind,"stripes")
  assert.equal(lookup(both,"sideB").kind,"stripes")
  const all = edit(second,"walls",image,true)
  assert.ok(!all.walls.some(styledWall))
  assert.equal(lookup(all,"sideB"),image)
})

test("one tile is saved for both sides, other walls and the floor, even after reopening", async () => {
  let state = startBuilding(samplePlan)
  for (const target of ["wall:0:sideA","wall:0:sideB","wall:2","walls","floor"]) {
    state = edit(state,target,image)
    const file = saveBuilding(samplePlan,state)
    const json = JSON.parse(await file.text())
    assert.equal(json.surfaces.tiles.length,1)
    assert.equal(json.walls[0].sideA.tile,0)
    assert.ok(file.size < 70000)
    const restored = await readFloorPlan(file)
    assert.deepEqual(restored.walls[0].sideA,image)
    assert.equal(floorTiles(restored.surfaces,restored.walls).length,1)
    state = startBuilding(restored)
  }
  const extra = editBuilding(state,{type:"blank"})
  const restored = await readFloorPlan(saveBuilding(samplePlan,extra))
  const [one,two] = restored.levels
  assert.equal(one.walls[0].sideB.tile,one.surfaces.floor.tile)
  assert.equal(one.walls[2].finish.tile,one.surfaces.walls.tile)
  assert.equal(floorTiles(two.surfaces,two.walls).length,0)
})

test("wallpapers share the eight-image allowance and reject invalid face data", async () => {
  let state = startBuilding(samplePlan)
  for (let i=0; i<textureLimit; i++) {
    state = edit(state,"wall:"+i+":sideA",{...image,tile:{...tile,aspect:2+i/10}})
  }
  assert.equal(paint("floor",image,state),null)
  assert.equal(paint("wall:0:sideB",image,state),null)
  assert.ok(paint("wall:0:sideA",image,state))
  assert.ok(paint("floor",state.walls[0].sideA,state))
  const json = JSON.parse(await saveBuilding(samplePlan,state).text())
  const finish = json.walls[0].sideA
  for (const patch of [{tile:-1},{tile:"0"},{tile:textureLimit},{kind:"checker"},{rotation:360}]) {
    json.walls[0].sideA = {...finish,...patch}
    assert.throws(() => parseFloorPlan(json))
  }
})

test("3D picks the facing side without duplicate faces, mirrors or blocked openings", () => {
  const walls = [{ x1:0.1,x2:0.9,y1:0.4,y2:0.4,height:0.2,thickness:0.02,
    sideA:image,sideB:{...image,rotation:0},opening:{kind:"window",width:0.25,center:0.375} }]
  const plan = planGeometry(walls,1000,1000)
  const scene = new THREE.Scene()
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(500,500),new THREE.MeshStandardMaterial())
  const manager = createPlanSurfaces(scene,floor,plan,0.5)
  const config = {surfaces:plainPlan,rooms:[],byRoom:new Map()}
  const meshes = manager.update(plan.boxes,walls,null,config,false)
  const ray = (x,y,sign) => new THREE.Raycaster(new THREE.Vector3(x,y,200+sign*20),
    new THREE.Vector3(0,0,-sign)).intersectObjects(meshes,false)
  assert.equal(meshes.reduce((n,m) => n+m.geometry.index.count*m.count,0),plan.boxes.length*36)
  assert.equal(ray(201,50,1).length,0)
  assert.equal(ray(201,50,-1).length,0)
  const [a] = ray(201,93,1), [b] = ray(201,93,-1)
  assert.equal(pickedWallSide(a),"sideA")
  assert.equal(pickedWallSide(b),"sideB")
  assert.equal(a.object.material.map,b.object.material.map)
  const { tileRate, tileFrame } = a.object.geometry.attributes
  assert.ok(Math.abs(tileRate.getY(0)/tileRate.getX(0)-1.5)<1e-6)
  assert.ok(Math.abs(tileFrame.getW(0)-Math.PI/2)<1e-6)
  for (const [i,box] of plan.boxes.entries()) {
    assert.equal(tileFrame.getX(i),box.x-50)
    assert.equal(tileFrame.getY(i),450-box.x)
    assert.equal(tileFrame.getZ(i),100)
  }
  let disposed = 0
  a.object.material.map.addEventListener("dispose",()=>disposed++)
  manager.update([],[],null,config,false)
  assert.equal(disposed,1)
  manager.dispose()
  assert.equal(scene.children.length,0)
  floor.geometry.dispose()
  floor.material.dispose()
})
