import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { createPlanLights } from "../src/components/planLights.js"
import { defaultLighting, lightLimit, newLight, connectLamp, placeLight } from "../src/components/floorLighting.js"
import { mountedLights, snapFixture } from "../src/components/lightMounts.js"
import { placementError } from "../src/components/lightPlacement.js"
import { newItem } from "../src/components/furniture.js"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { readFloorPlan, saveBuilding, samplePlan as plan } from "../src/components/floorEditing.js"

const { walls } = plan
const furniture = [
  { ...newItem("bench"), x:0.25, y:0.6 },
  { ...newItem("nightstand"), x:0.66, y:0.28 },
  { ...newItem("floorLamp"), x:0.46, y:0.3 },
]
const mount = { kind:"strip", wall:1, t:0.5, side:1 }
const settings = { ...defaultLighting, mode:"night", lights:[
  { ...newLight(0.3,0.4),kind:"chandelier" },
  { ...newLight(0.725,0.14), ...mount },
  { ...newLight(0.53,0.47),kind:"sconce",wall:7,t:0.84,side:1 },
] }
const lighting = connectLamp(connectLamp(settings,furniture,1),furniture,2)
const world = state => mountedLights(state.lighting,plan,state.walls,state.furniture)
const initial = startBuilding({ ...plan,furniture,lighting })

test("wall placement snaps to either face in drawing coordinates and excludes windows, ends and doors", () => {
  const point = { x:0.725, y:0.15 }
  const snap = snapFixture(point,"strip",plan,walls)
  assert.ok(Math.abs(snap.mount.t-0.5)<1e-6)
  assert.equal(snap.mount.wall,1)
  assert.equal(snap.mount.side,1)
  assert.ok(snap.point.y > walls[1].y1)
  assert.equal(placementError(snap.point,{ plan,walls,materials:{},lighting:defaultLighting,
    kind:"strip",snap,ceiling:40 }),"")
  const back = snapFixture({ ...point,y:0.09 },"sconce",plan,walls)
  assert.equal(back.mount.side,-1)
  assert.ok(back.point.y < walls[1].y1)
  for (const [x,y] of [[0.325,0.14],[0.552,0.14],[0.54,0.33],[0.73,0.35]]) {
    assert.ok(!snapFixture({x,y},"strip",plan,walls))
  }
  const diagonal = snapFixture({ x:0.5,y:0.51 },"sconce",plan,[{ ...walls[1],x1:0,y1:0,x2:1,y2:1 }])
  assert.ok(diagonal.point.y > diagonal.point.x)
})

test("lamps follow furniture moves, rotations and resizing, and cannot be double counted", () => {
  assert.equal(connectLamp(lighting,furniture,1),lighting)
  assert.equal(connectLamp(lighting,furniture,0),lighting)
  assert.equal(placeLight(lighting,3,0.25,0.75),lighting)
  const moved = editBuilding(initial,{ furniture:furniture.map((p,i) => i === 1
    ? { ...p, x:0.83, scale:150, rotation:90 } : p) })
  const lamp = world(moved).lights[3]
  assert.equal(lamp.x,0.83)
  assert.equal(lamp.nx,-1)
  assert.equal(lamp.diameter,world(initial).lights[3].diameter*1.5)
  const removed = editBuilding(moved,{ furniture:moved.furniture.slice(1) })
  assert.equal(removed.lighting.lights[3].item,0)
  const next = editBuilding(removed,{ furniture:removed.furniture.slice(1) })
  assert.equal(next.lighting.lights.length,4)
  assert.equal(next.lighting.lights[3].item,0)
  assert.deepEqual(editBuilding(next,{ type:"undo" }).lighting,removed.lighting)
})

test("wall fixtures move with walls, pause across new openings and detach with deleted walls", () => {
  const shortened = editBuilding(initial,{ walls:walls.map((w,i) => i === 1 ? { ...w,x2:0.8 } : w) })
  assert.ok(Math.abs(world(shortened).lights[1].x-0.675)<1e-6)
  const window = editBuilding(initial,{ walls:walls.map((w,i) => i === 1 ? { ...w,opening:walls[0].opening } : w) })
  assert.equal(world(window).lights[1].blocked,true)
  const deleted = editBuilding(initial,{ walls:walls.filter((_,i) => i !== 1) })
  assert.equal(deleted.lighting.lights[1].kind,"sconce")
  assert.equal(deleted.lighting.lights[1].wall,6)
  assert.equal(editBuilding(deleted,{type:"undo"}).lighting,lighting)
})

test("multi-floor save keeps links local and rejects corrupt or duplicated mounts", async () => {
  const copy = editBuilding(initial,{type:"duplicate"})
  const saved = await readFloorPlan(saveBuilding(plan,copy))
  assert.deepEqual(saved.levels.map(f => f.lighting),[lighting,lighting])
  for (const invalid of [{ ...mount,t:3 },{ ...mount,wall:100 },{ ...mount,side:0 },
    { kind:"lamp", item:0 },{ kind:"lamp",item:1 },{ kind:"lamp", item:-1 },{kind:"unknown"}]) {
    const data = { ...lighting, lights:[...lighting.lights,{ ...newLight(0.5,0.5),...invalid }] }
    await assert.rejects(readFloorPlan(saveBuilding(plan,{ ...initial,lighting:data })))
  }
})

test("all fixtures share six shadow slots, independent power, picking and cleanup", () => {
  const scene = new THREE.Scene()
  const rig = createPlanLights(scene,{ width:500,depth:350 })
  const all = placeLight(world(initial),"add",0.3,0.72)
  assert.equal(all.lights.length,lightLimit)
  assert.equal(placeLight(all,"add",0.1,0.2),all)
  rig.update(all,40,null,true,false)
  scene.updateMatrixWorld()
  const spots = scene.children.filter(o => o.isSpotLight)
  assert.equal(spots.length,lightLimit)
  assert.ok(spots.every(s => s.intensity > 0 && s.shadow.mapSize.width === 256))
  assert.ok(spots[1].target.position.z > spots[1].position.z)
  assert.ok(spots[2].target.position.x < spots[2].position.x)
  assert.ok(spots[4].position.y > spots[3].position.y)
  const ray = new THREE.Raycaster(new THREE.Vector3(150,100,140),new THREE.Vector3(0,-1,0))
  assert.equal(rig.pick(ray),0)
  rig.update({ ...all,enabled:false },40,null,true,false)
  assert.ok(spots.every(s => !s.intensity))
  rig.update({ ...all,lights:all.lights.map((l,i) => i === 4 ? { ...l,on:false } : l) },40,null,true,false)
  assert.equal(spots[4].intensity,0)
  assert.ok(spots[3].intensity>0)
  rig.dispose()
  assert.equal(scene.children.length,0)
})
