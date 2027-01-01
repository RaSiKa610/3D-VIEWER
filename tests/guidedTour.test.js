import test from "node:test"
import assert from "node:assert/strict"
import { samplePlan } from "../src/components/floorEditing.js"
import { startBuilding } from "../src/components/building.js"
import { sampleFurniture } from "../src/components/furniture.js"
import { roomAt } from "../src/components/planFinishes.js"
import { defaultStair, floorFlights } from "../src/components/stairs.js"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { planTour, tourPose } from "../src/components/guidedTour.js"

const plan = { ...samplePlan, furniture: sampleFurniture }
const scale = { metersPerPixel: 0.012, unit: "m" }
const stair = { ...defaultStair, x: 0.165, y: 0.48, rotation: 90, width: 6 }

test("a tour uses room names and real areas across floors without modifying the plan", () => {
  const { levels } = startBuilding({ levels: [
    { ...plan, stair }, { ...plan, roomNames: [{ x: 0.72, y: 0.32, name: "Guest room" }] },
  ] })
  const original = JSON.stringify(levels)
  const route = planTour(levels, plan, scale)
  assert.deepEqual(route.map(stop => stop.name), ["Living Room", "Bedroom", "Office", "Living Room", "Guest room", "Office"])
  assert.deepEqual(route.map(stop => stop.floor), [0, 0, 0, 1, 1, 1])
  assert.equal(route[0].area, "34.344 m²")
  for (const stop of route) {
    const world = createWalkWorld({ ...plan, ...levels[stop.floor], scale, flights: floorFlights(levels, stop.floor, plan) })
    for (let i = 0; i <= 100; i++) {
      const p = tourPose(stop, i / 100, false)
      assert.equal(roomAt([stop], p.x * 2, p.z * 2), 0)
      assert.ok(world.reset(p.x, p.z, p.heading))
    }
  }
  assert.equal(JSON.stringify(levels), original)
})

test("tour poses clamp to the stop and reduced motion keeps the view still", () => {
  const { levels } = startBuilding(plan)
  const [stop] = planTour(levels, plan)
  assert.equal(stop.area, null)
  assert.deepEqual(tourPose(stop, -1), tourPose(stop, 0))
  assert.deepEqual(tourPose(stop, 5), tourPose(stop, 1))
  assert.notEqual(tourPose(stop, 0).heading, tourPose(stop, 1).heading)
  assert.deepEqual(tourPose(stop, 0, true), tourPose(stop, 1, true))
})

test("empty floors are skipped and open floor plans get a clear overview", () => {
  const { levels } = startBuilding({ levels: [{}, { walls: plan.walls.slice(0, 2) }] })
  const route = planTour(levels, plan)
  assert.equal(route.length, 1)
  assert.equal(route[0].floor, 1)
  assert.equal(route[0].name, "Floor overview")
  assert.deepEqual(planTour([levels[0]], plan), [])
})

test("nested rooms have distinct stops and an obstructed room is skipped", () => {
  const rectangle = (a,b) => [[a,a,b,a],[b,a,b,b],[b,b,a,b],[a,b,a,a]].map(([x1,y1,x2,y2]) =>
    ({ x1, y1, x2, y2, thickness: 0.01 }))
  const layout = { imageWidth: 500, imageHeight: 500, walls: [...rectangle(0.05,0.95), ...rectangle(0.4,0.6)] }
  const route = planTour(startBuilding(layout).levels, layout)
  assert.equal(route.length, 2)
  for (const s of route) {
    assert.equal(roomAt([s], s.x, s.z), 0)
    assert.equal(roomAt([s], tourPose(s, 1).x, tourPose(s, 1).z), 0)
  }
  const blocked = startBuilding({ ...layout, furniture: [{ ...sampleFurniture[8], x: 0.5, y: 0.5, scale: 200 }] })
  assert.equal(planTour(blocked.levels, layout).length, 1)
})
