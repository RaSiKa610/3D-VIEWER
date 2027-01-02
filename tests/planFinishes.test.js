import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { editHistory, readFloorPlan, samplePlan, saveFloorPlan, startHistory } from "../src/components/floorEditing.js"
import { sampleFurniture } from "../src/components/furniture.js"
import { planRooms } from "../src/components/planRooms.js"
import { planGeometry } from "../src/components/planGeometry.js"
import { finishes, finishFor, locateFinishes, originalFloor, originalWall, paint, plainPlan, preset,
  roomAt, roomLimit } from "../src/components/planFinishes.js"
import { createPlanSurfaces } from "../src/components/planSurfaceMeshes.js"
import { texturePixels, tileSize } from "../src/components/planTextures.js"

const { walls } = samplePlan
const { rooms } = planRooms(walls, samplePlan)
const oak = preset("wood")
const brick = { ...preset("brick"), color: "#aaff55", size: 155 }
const surfaces = { walls: preset("plaster"), floor: oak, rooms: [{ x: 0.7, y: 0.3, finish: preset("tile") }] }
const context = { walls, surfaces, rooms, plan: samplePlan }

test("room finishes follow their location when room numbers change, including holes", () => {
  assert.equal(roomAt(rooms, 700, 210), 1)
  assert.equal(roomAt(rooms, 0, 0), -1)
  const reordered = [rooms[1], rooms[2], rooms[0]]
  assert.equal(locateFinishes(reordered, surfaces, samplePlan).get(0).kind, "tile")
  assert.equal(locateFinishes([], surfaces, samplePlan).size, 0)
  const ring = (a, b) => [{ x: a, y: a }, { x: a, y: b }, { x: b, y: b }, { x: b, y: a }]
  const nested = [{ rings: [ring(0, 5), ring(1, 3)] }, { rings: [ring(1, 3)] }]
  assert.equal(roomAt(nested, 2, 2), 1)
  assert.equal(roomAt(nested, 4, 2), 0)
})

test("room overrides, defaults, reset and applying to every room stay distinct", () => {
  const room = paint("room:0", brick, context).surfaces
  const locations = locateFinishes(rooms, room, samplePlan)
  assert.equal(locations.size, 2)
  assert.deepEqual(finishFor("room:0", walls, room, locations), brick)
  assert.deepEqual(finishFor("room:2", walls, room, locations), oak)
  assert.deepEqual(paint("room:0", null, { ...context, surfaces: room }).surfaces, surfaces)
  assert.equal(paint("floor", oak, context).surfaces.rooms.length, 1)
  assert.equal(paint("floor", oak, context, true).surfaces.rooms.length, 0)
  assert.deepEqual(finishFor("floor", walls, plainPlan, new Map()), originalFloor)
})

test("wall finishes preserve openings, follow walls and undo in one step per gesture", () => {
  const first = startHistory(walls)
  const gesture = Symbol()
  let state = first
  for (const size of [110, 140, 155]) {
    state = editHistory(state, { ...paint("wall:0", { ...brick, size }, { ...context, walls: state.walls }), gesture })
  }
  assert.equal(state.walls[0].opening, walls[0].opening)
  assert.equal(state.walls[1], walls[1])
  assert.deepEqual(state.walls[0].finish, brick)
  assert.equal(state.past.length, 1)
  assert.equal(editHistory(state, { type: "undo" }).walls, walls)
  const uniform = paint("walls", oak, { ...context, walls: state.walls }, true)
  assert.equal(uniform.walls[0].finish, undefined)
  assert.deepEqual(uniform.surfaces.walls, oak)
  assert.equal(finishFor("wall:0", walls, plainPlan, new Map()), originalWall)
})

test("styled plans preserve calibration, traces and furniture without embedding textures", async () => {
  const custom = paint("wall:0", brick, context).walls
  const scale = { metersPerPixel: 0.01, unit: "ft" }
  const outlines = [[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]]
  const file = saveFloorPlan(samplePlan, custom, sampleFurniture, scale, outlines, surfaces)
  const text = await file.text()
  assert.equal(JSON.parse(text).version, 4)
  assert.ok(file.size < 5000 && !text.includes("data:"))
  const restored = await readFloorPlan(file)
  assert.deepEqual(restored.surfaces, surfaces)
  assert.deepEqual(restored.walls[0].finish, brick)
  assert.deepEqual(restored.calibration, scale)
  assert.deepEqual(restored.furniture, sampleFurniture)
  assert.deepEqual(restored.outlines, outlines)
  const legacy = await readFloorPlan(saveFloorPlan(samplePlan, walls, sampleFurniture, scale))
  assert.equal(legacy.surfaces, undefined)
})

test("unsupported finishes and invalid room locations cannot be imported", async () => {
  const invalid = [{ kind: "__proto__" }, { kind: "unknown" }, { color: "red" }, { size: -10 }, { size: 251 }]
  for (const patch of invalid) {
    const file = saveFloorPlan(samplePlan, walls, [], null, [], { ...surfaces, floor: { ...oak, ...patch } })
    await assert.rejects(readFloorPlan(file), /valid Bluaxoon/)
  }
  for (const points of [[{ x: 1.2, y: 0, finish: oak }], Array(roomLimit + 1).fill(surfaces.rooms[0])]) {
    await assert.rejects(readFloorPlan(saveFloorPlan(samplePlan, walls, [], null, [], { ...surfaces, rooms: points })))
  }
})

test("all preset previews share small, opaque, repeatable texture tiles", () => {
  const patterns = new Set()
  for (const kind of Object.keys(finishes)) {
    const pixels = texturePixels(kind)
    assert.equal(pixels, texturePixels(kind))
    assert.equal(pixels.length, tileSize * tileSize * 4)
    assert.ok(pixels.every((n, i) => i % 4 !== 3 || n === 255))
    patterns.add(pixels)
  }
  assert.equal(patterns.size, 12)
})

test("3D surfaces batch openings, share maps, face upward, hide on inspection and release resources", () => {
  const custom = paint("wall:0", brick, context).walls
  const scene = new THREE.Scene()
  const plan = planGeometry(custom, 1000, 700)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(plan.width, plan.depth), new THREE.MeshStandardMaterial())
  const manager = createPlanSurfaces(scene, floor, plan, 0.5)
  const config = { surfaces, rooms, byRoom: locateFinishes(rooms, surfaces, samplePlan), enclosed: true, target: "room:1" }
  const batches = manager.update(plan.boxes, custom, null, config, false)
  assert.equal(batches.length, 2)
  assert.deepEqual(batches[0].userData.walls, [0, 0, 0, 0])
  assert.equal(batches[0].geometry.attributes.tileRate.getX(0), batches[0].geometry.attributes.tileRate.getX(3))
  const patches = scene.children.filter(m => m.isMesh && !m.isInstancedMesh)
  assert.equal(patches.length, 3)
  assert.ok(patches.every(m => m.geometry.attributes.normal.getY(0) === 1))
  assert.equal(patches[0].material.map, patches[2].material.map)
  assert.equal(floor.visible, false)
  manager.update([], custom, null, config, true)
  assert.ok(patches.every(m => !m.visible))
  assert.equal(floor.visible, true)
  manager.update(plan.boxes, custom, null, { ...config, rooms: [], byRoom: new Map(), enclosed: false }, false)
  assert.ok(patches.every(m => !m.parent))
  assert.equal(floor.material.map.image.data, texturePixels("wood"))
  let released = false
  floor.material.map.addEventListener("dispose", () => { released = true })
  manager.dispose()
  assert.equal(scene.children.length, 0)
  assert.ok(released)
  floor.geometry.dispose()
  floor.material.dispose()
})
