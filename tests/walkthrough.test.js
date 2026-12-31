import test from "node:test"
import assert from "node:assert/strict"
import { createWalkWorld } from "../src/components/walkWorld.js"
import { walkInput } from "../src/components/walkInput.js"
import { samplePlan, wallLength } from "../src/components/floorEditing.js"
import { sampleFurniture } from "../src/components/furniture.js"
import { planRooms } from "../src/components/planRooms.js"

const plan = { imageWidth: 1000, imageHeight: 800 }
const wall = { x1: 0, y1: 0.5, x2: 1, y2: 0.5, thickness: 0.01, height: 0.12 }
const door = { kind: "door", center: 0.5, width: 0.08 }
const walk = (world, n = 120, forward = 1, right = 0) => {
  for (let i = 0; i < n; i++) world.move(forward, right, 1 / 60)
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7)

test("sample study door blocks, opens, and lets the player enter until the chair", () => {
  const walls = samplePlan.walls.map(w => ({ ...w, height: 0.13,
    opening: w.opening?.kind === "door"
      ? { ...w.opening, width: 60 / wallLength(w, samplePlan), details: { side: "front" } } : w.opening }))
  const rooms = planRooms(walls, samplePlan).rooms
  const world = createWalkWorld({ ...samplePlan, walls, rooms, furniture: sampleFurniture })
  assert.ok(world.reset(225, 248.75, Math.PI / 2))
  assert.equal(world.nearbyDoor().frame.index, 8)
  walk(world)
  assert.ok(world.player.x > 260 && world.player.x < 275)
  assert.ok(world.toggleDoor())
  walk(world, 200)
  assert.ok(world.player.x > 350 && world.player.x < 370)
  assert.equal(world.nearbyDoor(), undefined)
  assert.equal(world.toggleDoor(), false)
  assert.deepEqual(walls[8].opening.details, { side: "front" })
})

test("openings honor hinges, swing direction and clearance on both sides", () => {
  for (const hinge of ["left", "right"]) for (const side of ["front", "back"]) {
    const opening = { ...door, details: { side, hinge, angle: 0 } }
    const world = createWalkWorld({ ...plan, walls: [{ ...wall, opening }] })
    assert.ok(world.reset(250, 230))
    assert.ok(world.toggleDoor())
    const leafX = hinge === "left" ? 233 : 267
    assert.equal(world.relocate(leafX, side === "front" ? 220 : 180), false)
    assert.ok(world.relocate(250, 200))
    assert.equal(world.toggleDoor(), false)
    assert.ok(world.relocate(250, 172))
    assert.ok(world.toggleDoor())
    assert.equal(opening.details.angle, 0)
    walk(world, 120, -1)
    assert.ok(world.player.z < 200)
  }
})

test("windows, ultra-thin walls and drawing edges prevent passage", () => {
  for (const opening of [undefined, { ...door, kind: "window", details: { style: "sliding", slide: 100 } }]) {
    const world = createWalkWorld({ ...plan, walls: [{ ...wall, opening, thickness: 0.000001 }] })
    assert.ok(world.reset(250, 220))
    for (let i = 0; i < 40; i++) world.move(1, 0, 10)
    assert.ok(world.player.z >= 200 + world.radius)
    assert.equal(world.relocate(250, 200), false)
    assert.equal(world.relocate(-1, 200), false)
    assert.equal(world.toggleDoor(), false)
    walk(world, 550, 0, -1)
    assert.ok(world.player.x >= world.radius && world.player.x < world.radius + 1)
  }
})

test("a second wall blocks door interaction and angled furniture uses its rotated footprint", () => {
  const world = createWalkWorld({ ...plan,
    walls: [{ ...wall, opening: door }, { ...wall, y1: 0.55, y2: 0.55 }],
    furniture: [{ kind: "sofa", x: 0.5, y: 0.25, rotation: 45, scale: 100 }],
  })
  assert.ok(world.reset(250, 235))
  assert.equal(world.nearbyDoor(), undefined)
  assert.equal(world.relocate(275, 125), false)
  assert.equal(world.relocate(275, 75), true)
})

test("spawn points avoid obstructions and handle plans without clear floor space", () => {
  const world = createWalkWorld({ ...plan, walls: [{ ...wall, y1: 0, y2: 1 }] })
  assert.equal(world.relocate(250, 200), false)
  assert.ok(world.reset())
  assert.equal(createWalkWorld({ ...plan, walls: [{ ...wall, thickness: 1 }] }), null)
})

test("the calibrated camera maintains a consistent eye level and diagonal speed", () => {
  const world = createWalkWorld({ ...plan, walls: [], scale: { metersPerPixel: 0.04, unit: "ft" } })
  close(world.eye, 20)
  walk(world, 60, 1, 1)
  close(Math.hypot(world.player.x - world.start.x, world.player.z - world.start.z), world.eye * 0.95)
  assert.ok(world.reset())
  close(world.player.x, world.start.x)
  close(world.player.z, world.start.z)
})

test("keyboard and touch stop on release, blur and disposal, and drag only changes the view", t => {
  const world = createWalkWorld({ ...plan, walls: [] })
  const canvas = Object.assign(new EventTarget(), { clientWidth: 500, clientHeight: 300, setPointerCapture() {} })
  const queue = new Map()
  let sequence = 0, doors = 0
  const globals = {
    window: new EventTarget(), document: new EventTarget(),
    requestAnimationFrame: callback => { queue.set(++sequence, callback); return sequence },
    cancelAnimationFrame: id => queue.delete(id),
  }
  for (const key of Object.keys(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else delete globalThis[key]
    })
  }
  Object.assign(globalThis, globals)
  const frame = () => {
    const batch = [...queue.values()]
    queue.clear()
    for (const run of batch) run(performance.now() + 30)
  }
  const emit = (target, name, values) => target.dispatchEvent(Object.assign(new Event(name), values))
  const input = walkInput(world, canvas, () => {}, () => doors++)
  assert.equal(queue.size, 0)
  emit(window, "keydown", { code: "KeyW" })
  frame()
  assert.ok(world.player.z < world.start.z)
  const stop = world.player.z
  emit(window, "keyup", { code: "KeyW" })
  frame()
  assert.equal(queue.size, 0)
  close(world.player.z, stop)
  input.hold(13, "KeyD")
  frame()
  assert.ok(world.player.x > world.start.x)
  input.hold(13)
  frame()
  assert.equal(queue.size, 0)
  emit(canvas, "pointerdown", { pointerId: 1, button: 0, clientX: 50, clientY: 60 })
  emit(canvas, "pointermove", { pointerId: 1, clientX: 100, clientY: 20 })
  assert.ok(world.player.heading > 0 && world.player.pitch > 0)
  close(world.player.z, stop)
  emit(window, "keydown", { code: "KeyE" })
  emit(window, "keydown", { code: "KeyE", repeat: true })
  assert.equal(doors, 1)
  input.hold(14, "KeyA")
  emit(window, "blur")
  assert.equal(queue.size, 0)
  input.dispose()
  emit(window, "keydown", { code: "ArrowRight" })
  assert.equal(queue.size, 0)
})
