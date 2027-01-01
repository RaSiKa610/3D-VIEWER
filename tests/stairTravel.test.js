import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { defaultStair, floorFlights } from "../src/components/stairs.js"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { createStairViews, prepareStairTravel } from "../src/components/stairTravel.js"
import { startBuilding } from "../src/components/building.js"
import { samplePlan } from "../src/components/floorEditing.js"
import { sampleFurniture } from "../src/components/furniture.js"

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b)
const plan = { imageWidth: 1000, imageHeight: 700 }
const walls = height => [{ x1: 0.05, x2: 0.95, y1: 0.1, y2: 0.1, height, thickness: 0.01 }]
function walk(levels, index, scale) {
  const flights = floorFlights(levels, index, plan)
  const world = createWalkWorld({ ...plan, ...levels[index], flights, scale })
  assert.ok(world.arrive(flights[0].stair))
  return world
}

test("stair camera follows the treads and lands facing forward at the next eye height", () => {
  for (const rotation of [0, 90, 180, 270]) for (const source of [0, 1]) {
    const stair = { ...defaultStair, rotation, steps: source ? 24 : 8 }
    const { levels } = startBuilding({ levels: [{ stair, walls: walls(0.13) }, { walls: walls(0.08) }] })
    const world = walk(levels, source)
    const flight = world.nearbyStair()
    const sign = source ? -1 : 1
    world.player.heading = 7 * Math.PI - 0.15
    world.player.pitch = 0.6
    const { duration, pose, end } = prepareStairTravel(world, flight, levels, plan)
    const start = pose(0)
    for (const key of ["x","z","heading","pitch"]) close(start[key], world.player[key])
    close(start.y, world.eye)
    let last = start
    for (let i = 1; i <= 240; i++) {
      const p = pose(duration * i / 240)
      assert.ok((p.y - last.y) * sign >= -1e-6)
      assert.ok(Math.abs(p.heading - last.heading) < 0.16)
      close((p.x - flight.x) * flight.dz - (p.z - flight.z) * flight.dx, 0)
      if (Math.abs(p.y - start.y) > 0.001 && p.y < flight.rise && p.y > 0 && !source) {
        assert.ok(Math.abs((p.x - flight.x) * flight.dx + (p.z - flight.z) * flight.dz) <= flight.run / 2)
      }
      last = p
    }
    const target = walk(levels, 1 - source)
    close(last.y, target.eye + sign * flight.rise)
    close(last.x, end.x)
    close(last.z, end.z)
    close(last.pitch, end.pitch)
    close(Math.sin(last.heading), sign * flight.dx)
    close(-Math.cos(last.heading), sign * flight.dz)
    assert.ok(target.reset(end.x, end.z, end.heading))
    assert.equal(target.nearbyStair().destination, source)
    close(pose(duration + 100).y, last.y)
  }
})

test("adjoining rooms appear before travel, stay aligned through the crossing and release on exit", () => {
  const stair = { ...defaultStair, x: 0.165, y: 0.48, width: 6, rotation: 90 }
  const scale = { metersPerPixel: 0.025 }
  const floor = { walls: samplePlan.walls, furniture: sampleFurniture }
  const { levels } = startBuilding({ levels: [{ ...floor, stair }, floor] })
  const scene = new THREE.Scene()
  for (const index of [0, 1]) {
    const world = walk(levels, index, scale)
    const flight = world.nearbyStair()
    const views = createStairViews(scene, [flight], levels, plan, "ivory")
    const camera = new THREE.PerspectiveCamera(75, 1.3, 0.25, 3000)
    const { x, z } = world.player
    camera.position.set(x, world.eye, z)
    camera.lookAt(x, world.eye, z + (index ? 1 : -1))
    views.update(camera)
    assert.equal(scene.children.length, 0)
    camera.lookAt(flight.x, index ? 0 : flight.rise, flight.z)
    views.update(camera)
    assert.equal(scene.children.length, 1)
    const layer = scene.children[0]
    assert.deepEqual(layer.position.toArray(), [0, index ? -flight.rise : flight.rise, 0])
    assert.ok(layer.getObjectByName("Ceiling"))
    const floor = layer.children[0]
    assert.equal(!!floor.material.userData.stairwell, !index)
    assert.ok(layer.children.some(c => c.userData.walls))
    assert.ok(layer.children.some(c => c.userData.indices))
    assert.ok(layer.children.every(c => !c.castShadow))
    camera.lookAt(x, world.eye, z + (index ? 1 : -1))
    views.update(camera)
    assert.equal(layer.visible, false)
    const path = prepareStairTravel(world, flight, levels, plan, scale)
    for (let i = 0; i <= 20; i++) {
      const p = path.pose(i * path.duration / 20)
      camera.position.set(p.x, p.y, p.z)
      camera.rotation.set(p.pitch, -p.heading, 0, "YXZ")
      views.update(camera)
      assert.equal(scene.children.length, 1)
      assert.equal(scene.children[0], layer)
      assert.equal(layer.visible, true)
    }
    close(path.pose(path.duration).y, world.eye + layer.position.y)
    let released = false
    floor.geometry.addEventListener("dispose", () => { released = true })
    views.dispose()
    assert.ok(released)
    assert.equal(scene.children.length, 0)
  }
})

test("a middle landing draws only the facing connection and ignores disconnected floors", () => {
  const { levels } = startBuilding({ levels: [
    { stair: { ...defaultStair, x: 0.22 } }, { stair: { ...defaultStair, x: 0.78 } }, {}, {},
  ] })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(75, 1.3, 0.25, 3000)
  camera.position.set(250, 24, 175)
  assert.equal(createStairViews(scene, [], levels, plan, "ivory"), null)
  const flights = floorFlights(levels, 1, plan)
  const views = createStairViews(scene, flights, levels, plan, "off")
  for (const f of [...flights, ...flights]) {
    camera.lookAt(f.x, f.up ? f.rise : 0, f.z)
    views.update(camera)
    const visible = scene.children.filter(group => group.visible)
    assert.equal(visible.length, 1)
    assert.equal(visible[0].position.y, f.up ? f.rise : -f.rise)
    assert.equal(visible[0].getObjectByName("Ceiling"), undefined)
  }
  assert.equal(scene.children.length, 2)
  views.dispose()
  assert.equal(scene.children.length, 0)
})

test("travel refuses a blocked destination or a removed staircase without moving the player", () => {
  const { levels } = startBuilding({ levels: [{ stair: defaultStair }, {}] })
  const world = walk(levels, 0)
  const start = { ...world.player }
  const flight = world.nearbyStair()
  levels[1].furniture = [{ ...sampleFurniture[0], x: 0.5, y: 0.5 }]
  assert.match(prepareStairTravel(world, flight, levels, plan).error, /Floor 2/)
  levels[1].furniture = []
  levels[0].stair = null
  assert.ok(prepareStairTravel(world, flight, levels, plan).error)
  assert.deepEqual(world.player, start)
})
