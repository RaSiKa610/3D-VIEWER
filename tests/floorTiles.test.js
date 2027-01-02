import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { editBuilding, startBuilding } from "../src/components/building.js"
import { readFloorPlan, saveBuilding } from "../src/components/floorEditing.js"
import { encodeTile, floorPixels, importTile, readTile, textureLimit } from "../src/components/floorTiles.js"
import { packSurfaces, paint, plainPlan, preset, readSurfaces } from "../src/components/planFinishes.js"
import { createPlanSurfaces } from "../src/components/planSurfaceMeshes.js"
import { texturePixels, tileSize } from "../src/components/planTextures.js"

const pixels = texturePixels("floral")
const tile = encodeTile(pixels, 2)
const floor = { kind:"custom", tile, color:"#ffffff", size:100, rotation:90, gloss:75 }
const surfaces = { ...plainPlan, floor, rooms:[{ x:0.1, y:0.1, finish:{ ...floor, rotation:45 } }] }
const plan = { imageWidth:1000, imageHeight:700, walls:[], surfaces }

test("RGB tile preserves color and aspect and decodes only once", () => {
  assert.equal(tile.rgb.length, 65536)
  assert.deepEqual(readTile({ ...tile, name:"unused" }), tile)
  assert.deepEqual(floorPixels("custom",tile), pixels)
  assert.equal(floorPixels("custom",tile), floorPixels("custom",tile))
  assert.throws(() => encodeTile(pixels.slice(1),1))
})

test("image import rejects unsupported files before decoding and releases the bitmap", async () => {
  const file = { type:"image/png", size:420, name:"original.png" }
  for (const invalid of [{ type:"image/svg+xml" }, { size:0 }, { size:8388609 }]) {
    await assert.rejects(importTile({ ...file,...invalid }), /8 MiB/)
  }
  let closed = 0
  const bitmap = { width:600,height:300,close:() => closed++ }
  const ctx = {
    fillRect() { assert.equal(this.fillStyle,"#fff") },
    drawImage(...args) { assert.deepEqual(args,[bitmap,0,0,tileSize,tileSize]) },
    getImageData:() => ({data:pixels}),
  }
  globalThis.createImageBitmap = async () => bitmap
  globalThis.document = { createElement:() => ({getContext:() => ctx}) }
  try {
    assert.deepEqual(await importTile(file),tile)
    bitmap.width = 3000
    await assert.rejects(importTile(file), /8:1/)
    assert.equal(closed,2)
    globalThis.createImageBitmap = async () => { throw new Error() }
    await assert.rejects(importTile(file), /could not be opened/)
  } finally {
    delete globalThis.document
    delete globalThis.createImageBitmap
  }
})

test("saved plans contain one copy per floor and restore shared images and room controls", async () => {
  const state = startBuilding(plan)
  const file = saveBuilding(plan,state)
  assert.ok(file.size < 67 * 1024)
  const data = JSON.parse(await file.text())
  assert.equal(data.surfaces.tiles.length,1)
  assert.equal(data.surfaces.rooms[0].finish.tile,0)
  const restored = await readFloorPlan(file)
  assert.deepEqual(restored.surfaces,surfaces)
  assert.equal(restored.surfaces.floor.tile,restored.surfaces.rooms[0].finish.tile)
  const added = editBuilding(state,{ type:"blank" })
  const changed = editBuilding(added,paint("floor",preset("checker"),added))
  const multiple = await readFloorPlan(saveBuilding(plan,changed))
  assert.deepEqual(multiple.levels[0].surfaces,surfaces)
  assert.deepEqual(multiple.levels[1].surfaces.floor,preset("checker"))
  const all = editBuilding(state,paint("floor",preset("herringbone"),state,true))
  assert.equal(all.surfaces.rooms.length,0)
  assert.equal(packSurfaces(all.surfaces).tiles,undefined)
  assert.equal(editBuilding(all,{type:"undo"}).surfaces,surfaces)
})

test("saved textures reject invalid data, misplaced presets and out-of-range controls", () => {
  const data = packSurfaces(surfaces)
  for (const invalid of [{ rgb:"https://invalid.test" },{ rgb:"!".repeat(tile.rgb.length) },{aspect:0},{aspect:9}]) {
    assert.throws(() => readSurfaces({ ...data, tiles:[{ ...tile,...invalid }] }))
  }
  for (const invalid of [{tile:1},{tile:"0"},{rotation:360},{rotation:1.5},{gloss:101},{gloss:-1}]) {
    assert.throws(() => readSurfaces({ ...data, floor:{ ...data.floor,...invalid } }))
  }
  assert.throws(() => readSurfaces({ ...data, tiles:Array(textureLimit+1).fill(tile) }))
  for (const walls of [{...data.floor,tile:9},preset("floral")]) assert.throws(() => readSurfaces({ ...data, walls }))
  assert.throws(() => readSurfaces({ ...data, floor:preset("fan") }))
})

test("at the image limit the editor permits reuse and full-floor replacement", () => {
  const rooms = Array.from({length:textureLimit}, (_,i) => ({
    x:i/textureLimit, y:0.5, finish:{ ...floor, tile:{ ...tile, aspect:1+i/10 } },
  }))
  const state = { surfaces:{ ...plainPlan, rooms } }
  assert.equal(paint("floor",floor,state),null)
  assert.ok(paint("floor",rooms[0].finish,state))
  assert.ok(paint("floor",floor,state,true))
})

test("room and floor share a GPU map with independent rotated UVs, gloss and disposal", () => {
  const scene = new THREE.Scene()
  const base = new THREE.Mesh(new THREE.PlaneGeometry(144,72), new THREE.MeshStandardMaterial())
  const manager = createPlanSurfaces(scene,base,{ width:144,depth:72 },1)
  const rooms = [{ rings:[[{x:0,y:0},{x:144,y:0},{x:144,y:72},{x:0,y:72}]] }]
  const byRoom = new Map([[0,{ ...floor,rotation:0,gloss:50 }]])
  manager.update([],[],null,{ surfaces, rooms, byRoom },false)
  const room = scene.children.find(child => child.isMesh)
  const map = base.material.map
  assert.equal(room.material.map,map)
  assert.equal(room.material.roughness,0.5)
  assert.equal(base.material.roughness,0.25)
  const uv = base.geometry.attributes.uv
  assert.ok(Math.abs(uv.getX(1)) < 1e-6)
  assert.equal(uv.getY(1),-4)
  assert.equal(room.geometry.attributes.uv.getX(1),2)
  assert.equal(room.geometry.attributes.uv.getY(2),2)
  let disposed = 0
  map.addEventListener("dispose", () => disposed++)
  manager.update([],[],null,{ surfaces, rooms, byRoom:new Map() },false)
  assert.equal(disposed,0)
  manager.update([],[],null,{ surfaces:plainPlan, rooms, byRoom:new Map() },false)
  assert.equal(disposed,1)
  manager.dispose()
  assert.equal(disposed,1)
  base.geometry.dispose()
  base.material.dispose()
})
