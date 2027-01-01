import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { defaultStair, floorFlights } from "../src/components/stairs.js"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { prepareStairTravel } from "../src/components/stairTravel.js"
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

test("temporary rooms align with a calibrated staircase and release all scene children", () => {
  const stair = { ...defaultStair, x: 0.165, y: 0.48, width: 6, rotation: 90 }
  const scale = { metersPerPixel: 0.025 }
  const floor = { walls: samplePlan.walls, furniture: sampleFurniture }
  const { levels } = startBuilding({ levels: [{ ...floor, stair }, floor] })
  const scene = new THREE.Scene()
  for (const index of [0, 1]) {
    const world = walk(levels, index, scale)
    const flight = world.nearbyStair()
    const path = prepareStairTravel(world, flight, levels, plan, scale)
    const dispose = path.show(scene, "ivory")
    assert.equal(scene.children.length, 1)
    const layer = scene.children[0]
    assert.deepEqual(layer.position.toArray(), [0, index ? -flight.rise : flight.rise, 0])
    assert.ok(layer.getObjectByName("Ceiling"))
    const floor = layer.children[0]
    assert.equal(!!floor.material.userData.stairwell, !index)
    close(path.pose(path.duration).y, world.eye + layer.position.y)
    let released = false
    floor.geometry.addEventListener("dispose", () => { released = true })
    dispose()
    assert.ok(released)
    assert.equal(scene.children.length, 0)
  }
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
