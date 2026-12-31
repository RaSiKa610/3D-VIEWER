import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { defaultLighting, lightLimit, newLight, placeLight, roomLights, tones } from "../src/components/floorLighting.js"
import { createPlanLights } from "../src/components/planLights.js"
import { frameCeiling, placementError, placementPoint } from "../src/components/lightPlacement.js"
import { editHistory, startHistory, saveFloorPlan, readFloorPlan, samplePlan } from "../src/components/floorEditing.js"
import { planRooms } from "../src/components/planRooms.js"
import { roomAt } from "../src/components/planFinishes.js"
import { typicalWallHeight } from "../src/components/planGeometry.js"
import { createWalkWorld } from "../src/components/walkWorld.js"

const night = { mode: "night", enabled: true, direction: 225,
  lights: [newLight(0.2, 0.3), { ...newLight(0.8, 0.7), tone: "cool", brightness: 120, on: false }] }
const spots = scene => scene.children.filter(item => item.isSpotLight)
const rig = scene => createPlanLights(scene, { width: 500, depth: 350 })

test("the cursor, ceiling fixture and floor target align after resize on wide and tall plans", () => {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500)
  for (const plan of [{ width: 500, depth: 350 }, { width: 225, depth: 500 }]) {
    for (const [width, height] of [[1092, 743], [375, 416], [700, 245]]) {
      const rect = { width, height, left: 302, top: 78 }
      frameCeiling(camera, width, height, plan)
      for (const [x, y] of [[0.14, 0.9], [0.5, 0.5], [0.87, 0.05]]) {
        for (const level of [0, 60, 120]) {
          const ndc = new THREE.Vector3(x * plan.width, level, y * plan.depth).project(camera)
          const px = rect.left + (ndc.x + 1) * width / 2
          const py = rect.top + (1 - ndc.y) * height / 2
          const point = placementPoint(px, py, rect, plan)
          assert.ok(Math.abs(point.x - x) < 1e-9 && Math.abs(point.y - y) < 1e-9)
        }
      }
      assert.equal(placementPoint(rect.left + 1, rect.top + 1, rect, plan), null)
    }
  }
})

test("an occupied spot reports a conflict instead of selecting the other light", () => {
  const options = { plan: samplePlan, walls: samplePlan.walls, lighting: night, moving: null, ceiling: 65,
    materials: { enclosed: true, rooms: planRooms(samplePlan.walls, samplePlan).rooms } }
  assert.match(placementError(null, options), /drawing/)
  assert.match(placementError({ x: 0.01, y: 0.01 }, options), /room/)
  assert.match(placementError({ x: 0.11, y: 0.4 }, options), /wall/)
  assert.match(placementError(night.lights[0], options), /already/)
  assert.equal(placementError(night.lights[0], { ...options, moving: 0 }), "")
  assert.equal(placementError({ x: 0.35, y: 0.56 }, options), "")
})

test("adding, moving and undoing lights reuse shader slots and only invalidate affected shadows", () => {
  const scene = new THREE.Scene(), lights = rig(scene)
  lights.update(defaultLighting, 65, null, false, false)
  assert.equal(spots(scene).length, 0)
  lights.update(defaultLighting, 65, -1, false, false)
  const pool = spots(scene)
  assert.equal(pool.length, lightLimit)
  assert.ok(pool.every(light => !light.shadow.autoUpdate && !light.intensity))
  const afterDraw = () => {
    for (const light of [lights.sun, ...pool]) light.shadow.needsUpdate = false
  }
  const checkDirty = indices => {
    assert.equal(lights.sun.shadow.needsUpdate, false)
    assert.deepEqual(pool.flatMap((lamp, i) => lamp.shadow.needsUpdate ? [i] : []), indices)
    assert.deepEqual(spots(scene).map(light => light.id), pool.map(light => light.id))
    afterDraw()
  }
  afterDraw()
  let settings = defaultLighting
  for (let index = 0; index < lightLimit; index++) {
    settings = placeLight(settings, "add", (index + 1) / 8, 0.3)
    assert.equal(lights.update(settings, 65, index, false, false), true)
    checkDirty([index])
  }
  const moved = placeLight(settings, 1, 0.45, 0.6)
  lights.update(moved, 65, 1, false, false)
  checkDirty([1])
  lights.update(settings, 65, 1, false, false)
  checkDirty([1])
  const reduced = { ...settings, lights: settings.lights.slice(0, -1) }
  lights.update(reduced, 65, 0, false, false)
  checkDirty([])
  assert.equal(pool.at(-1).intensity, 0)
  scene.updateMatrixWorld()
  const ray = new THREE.Raycaster(new THREE.Vector3(375, 100, 105), new THREE.Vector3(0, -1, 0))
  assert.equal(lights.pick(ray), undefined)
  lights.invalidateShadows()
  assert.ok(lights.sun.shadow.needsUpdate)
  assert.ok(pool.slice(0, -1).every(light => light.shadow.needsUpdate))
  lights.dispose()
  assert.equal(scene.children.length, 0)
})

test("one ceiling light goes inside each detected room, up to the drawing limit", () => {
  const { rooms } = planRooms(samplePlan.walls, samplePlan)
  const lights = roomLights(rooms, samplePlan)
  assert.equal(lights.length, 3)
  assert.deepEqual(roomLights(rooms, samplePlan, [lights[0]]), lights.slice(1))
  assert.deepEqual(roomLights(rooms, samplePlan, lights), [])
  lights.forEach(({ x, y }, i) => {
    assert.equal(roomAt(rooms, x * samplePlan.imageWidth, y * samplePlan.imageHeight), i)
  })
  assert.equal(roomLights([...rooms, ...rooms, ...rooms], samplePlan).length, lightLimit)
  assert.deepEqual(roomLights([], samplePlan), [])
})

test("manual light placement and moves preserve independent settings and reject invalid points", () => {
  const moved = placeLight(night, 1, 0.4, 0.6)
  assert.deepEqual(moved.lights[1], { ...night.lights[1], x: 0.4, y: 0.6 })
  assert.equal(moved.lights[0], night.lights[0])
  assert.equal(night.lights[1].x, 0.8)
  assert.equal(placeLight(moved, 1, NaN, 0.5), moved)
  assert.equal(placeLight(moved, "add", 0.1, -0.1), moved)
  let settings = defaultLighting
  for (let i = 0; i < lightLimit; i++) settings = placeLight(settings, "add", 0.1 * i, 0.5)
  assert.equal(settings.lights.length, lightLimit)
  assert.equal(placeLight(settings, "add", 0.7, 0.1), settings)
  assert.equal(defaultLighting.lights.length, 0)
})

test("day, dusk and moonlight change sky, direction and brightness without changing the walk", () => {
  const scene = new THREE.Scene(), lights = rig(scene)
  const world = createWalkWorld({ ...samplePlan })
  const door = world.openings.find(o => o.kind === "door")
  assert.ok(world.relocate(door.x, door.z - 20))
  assert.ok(world.toggleDoor())
  const player = { ...world.player }
  const skies = new Set(), powers = []
  for (const mode of ["day", "dusk", "night"]) {
    lights.update({ ...night, mode }, 65, null, true, false)
    skies.add(scene.background.getHex())
    powers.push(lights.sun.intensity)
  }
  assert.equal(skies.size, 3)
  assert.ok(powers[0] > powers[1] && powers[1] > powers[2])
  const before = lights.sun.position.clone()
  lights.update({ ...night, direction: 45 }, 65, null, true, false)
  assert.ok(before.distanceTo(lights.sun.position) > 500)
  assert.deepEqual(world.player, player)
  assert.equal(door.options.angle, 90)
  lights.dispose()
})

test("overhead light position, falloff, shadow updates, selection and cleanup", () => {
  const scene = new THREE.Scene(), lights = rig(scene)
  const height = typicalWallHeight(samplePlan.walls)
  assert.equal(lights.update(night, height, 0, false, false), true)
  scene.updateMatrixWorld()
  const [warm, cool] = spots(scene)
  assert.equal(warm.color.getHex(), new THREE.Color(tones.warm).getHex())
  assert.deepEqual(warm.position.toArray(), [100, height * 0.92, 105])
  assert.deepEqual(warm.target.position.toArray(), [100, 0, 105])
  assert.equal(warm.shadow.mapSize.width, 256)
  warm.shadow.updateMatrices(warm)
  assert.ok(warm.shadow.camera.far > warm.position.y)
  assert.equal(cool.intensity, 0)
  const ray = new THREE.Raycaster(new THREE.Vector3(400, 100, 245), new THREE.Vector3(0, -1, 0))
  assert.equal(lights.pick(ray), 1)
  assert.equal(lights.update({ ...night, enabled: false }, height, 1, false, false), false)
  assert.equal(warm.intensity, 0)
  const changed = { ...night, lights: [night.lights[0], { ...night.lights[1], on: true }] }
  assert.equal(lights.update(changed, height, null, false, false), false)
  assert.ok(warm.intensity > 0 && cool.intensity > warm.intensity)
  const power = warm.intensity
  assert.equal(lights.update(changed, height * 2, null, false, false), true)
  assert.equal(warm.intensity, power * 4)
  assert.equal(lights.update(placeLight(changed, 1, 0.2, 0.5), height * 2, null, false, false), true)
  lights.update(night, height, null, false, true)
  assert.equal(spots(scene).length, 0)
  assert.equal(lights.sun.intensity, 2.05)
  lights.update(night, height, null, false, false)
  assert.equal(spots(scene).length, lightLimit)
  assert.equal(spots(scene).filter(light => light.intensity > 0).length, 1)
  lights.dispose()
  assert.equal(scene.children.length, 0)
})

test("one brightness gesture is one undo and version 6 saves lights with multiple openings", async () => {
  const walls = [{ ...samplePlan.walls[1], openings: [
    { kind: "door", center: 0.2, width: 0.16 }, { kind: "window", center: 0.75, width: 0.2 },
  ] }]
  const gesture = Symbol()
  let state = startHistory(walls)
  for (const brightness of [1, 30, 90]) {
    const lighting = { ...night, lights: [{ ...night.lights[0], brightness }, night.lights[1]] }
    state = editHistory(state, { lighting, gesture })
  }
  const undo = editHistory(state, { type: "undo" })
  assert.equal(undo.lighting, defaultLighting)
  const redo = editHistory(undo, { type: "redo" })
  assert.equal(redo.lighting, state.lighting)
  const file = saveFloorPlan({ ...samplePlan, lighting: redo.lighting }, walls)
  assert.equal(JSON.parse(await file.text()).version, 6)
  const saved = await readFloorPlan(file)
  assert.deepEqual(saved.lighting, state.lighting)
  assert.deepEqual(saved.walls[0].openings, walls[0].openings)
  const legacy = await readFloorPlan(saveFloorPlan(samplePlan, samplePlan.walls))
  assert.equal(startHistory(legacy.walls).lighting, defaultLighting)
})

test("invalid light counts, positions, brightness and unknown modes are rejected", async () => {
  for (const edit of [{ mode: "bad" }, { direction: 361 }, { enabled: 1 }, { lights: null },
    { lights: Array(lightLimit + 1).fill(night.lights[0]) },
    ...[{ brightness: 200 }, { on: 1 }, { tone: "__proto__" }, { x: -1 }, { y: 1.1 }]
      .map(change => ({ lights: [{ ...night.lights[0], ...change }] }))]) {
    const file = saveFloorPlan({ ...samplePlan, lighting: { ...night, ...edit } }, samplePlan.walls)
    await assert.rejects(readFloorPlan(file), /valid Bluaxoon/)
  }
})
