import test from "node:test"
import assert from "node:assert/strict"
import * as THREE from "three"
import { editHistory, readFloorPlan, saveFloorPlan, startHistory } from "../src/components/floorEditing.js"
import { frameColors, styles } from "../src/components/openingOptions.js"
import { openingParts } from "../src/components/openingParts.js"
import { createOpeningMeshes } from "../src/components/openingMeshes.js"
import { openingPreview, planGeometry } from "../src/components/planGeometry.js"

const plan = { imageWidth: 1000, imageHeight: 500 }
const wall = (kind, details, width = 0.12) => ({
  x1: 0, y1: 0.5, x2: 0.5, y2: 0.5, thickness: 0.016, height: 0.13,
  opening: { kind, width, center: 0.5, details },
})
const geometry = walls => planGeometry(walls, plan.imageWidth, plan.imageHeight)
const frame = (...args) => geometry([wall(...args)]).openings[0]
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " != " + b)

test("old openings keep their cutout size and new details follow a diagonal wall", async () => {
  const legacy = await readFloorPlan(saveFloorPlan(plan, [wall("door"), wall("window")]))
  const [door, window] = geometry(legacy.walls).openings
  close(door.top, 52)
  close(window.bottom, 65 * 0.35)
  assert.equal(door.options.angle, 0)
  assert.equal(window.options.style, "grid")
  const { boxes, openings: [o] } = geometry([{ ...wall("window", { top: 90, sill: 22 }), y2: 1 }])
  close(o.angle, -Math.atan2(125, 250))
  close(o.x, 125)
  close(o.z, 187.5)
  close(o.width, Math.hypot(125, 250) * 0.12)
  close(boxes[2].y - boxes[2].height / 2, o.top)
  close(boxes[3].height, o.bottom)
  const pane = openingParts([o]).find(p => p.material === "glass")
  close(pane.angle, o.angle)
  close(pane.y, (o.bottom + o.top) / 2)
})

test("all finishes and styles fit between floor and wall top at slider limits", () => {
  for (const kind of Object.keys(styles)) for (const style of Object.keys(styles[kind])) {
    for (const finish of Object.keys(frameColors)) for (const width of [0.05, 0.9]) {
      for (const [top, sill] of [[70, 60], [95, 10]]) {
        const o = frame(kind, { style, finish, top, sill }, width)
        const parts = openingParts([o])
        assert.ok(parts.some(p => p.color === frameColors[finish]))
        for (const p of parts) {
          assert.ok([p.x, p.y, p.z, p.angle].every(Number.isFinite))
          assert.ok([p.width, p.height, p.depth].every(n => Number.isFinite(n) && n > 0))
          assert.ok(p.y >= p.height / 2 && p.y + p.height / 2 <= o.wallHeight)
        }
      }
    }
  }
})

test("door pivots around fixed pins on either hinge and toward either face", () => {
  for (const hinge of ["left", "right"]) for (const side of ["front", "back"]) {
    const door = angle => openingParts([frame("door", { style: "flush", hinge, side, angle })])
    const pins = parts => parts.filter(p => p.material === "pin")
    const leaf = parts => parts.find(p => p.width > 20 && p.height > 40)
    const shut = door(0), open = door(90)
    assert.equal(pins(open).length, 3)
    assert.deepEqual(pins(open), pins(shut))
    const pin = pins(open)[0]
    const sign = side === "front" ? 1 : -1
    const direction = hinge === "left" ? 1 : -1
    close(leaf(open).angle, -sign * direction * Math.PI / 2)
    close(leaf(open).z, pin.z + sign * leaf(shut).width / 2)
    close(leaf(open).x, pin.x + direction * leaf(shut).depth / 2)
  }
})

test("sliding pane moves onto a separate track behind the fixed pane", () => {
  const glass = slide => openingParts([frame("window", { style: "sliding", slide })])
    .filter(p => p.material === "glass")
  const [left, right] = glass(0)
  const [moved, fixed] = glass(100)
  assert.deepEqual(right, fixed)
  assert.ok(left.x < right.x && moved.z < fixed.z)
  close(moved.x, fixed.x)
  close(glass(50)[0].x, (left.x + right.x) / 2)
})

test("a gesture undoes in one step and all settings survive redo and reopening", async () => {
  const walls = [wall("door"), wall("window")]
  const gesture = Symbol()
  let state = startHistory(walls)
  for (const angle of [15, 35, 70]) state = editHistory(state, { gesture, walls: [
    wall("door", { angle, hinge: "right", side: "front", finish: "walnut", style: "glazed", top: 91 }),
    wall("window", { style: "sliding", slide: 73, finish: "charcoal", top: 92, sill: 19 }),
  ] })
  const undo = editHistory(state, { type: "undo" })
  assert.deepEqual(undo.walls, walls)
  const redo = editHistory(undo, { type: "redo" })
  const restored = await readFloorPlan(saveFloorPlan(plan, redo.walls))
  assert.deepEqual(restored.walls, state.walls)
})

test("invalid door and window details are rejected on import", async () => {
  for (const details of [null, [], { style: "picture" }, { angle: 91 }, { hinge: 0 }, { side: "up" }]) {
    await assert.rejects(readFloorPlan(saveFloorPlan(plan, [wall("door", details)])), /valid Bluaxoon/)
  }
  for (const details of [{ finish: "constructor" }, { top: 69 }, { sill: 90 }, { slide: -1 }]) {
    await assert.rejects(readFloorPlan(saveFloorPlan(plan, [wall("window", details)])), /valid Bluaxoon/)
  }
})

test("instancing preserves click selection through growth, removal and cleanup", () => {
  const scene = new THREE.Scene()
  const fixtures = createOpeningMeshes(scene)
  const pane = { ...frame("window", { style: "picture" }), index: 42 }
  const door = { ...frame("door"), x: 0 }
  const ray = new THREE.Raycaster(new THREE.Vector3(pane.x, (pane.top + pane.bottom) / 2, pane.z + 100),
    new THREE.Vector3(0, 0, -1))
  const selected = meshes => {
    const [hit] = ray.intersectObjects(meshes, false)
    assert.ok(hit.object.material.transparent)
    return hit.object.userData.walls[hit.instanceId]
  }
  assert.equal(selected(fixtures.update([pane])), 42)
  const many = Array.from({ length: 100 }, (_, i) => ({ ...door, x: -i * 100, index: i }))
  const meshes = fixtures.update([...many, pane])
  assert.ok(meshes.length <= 5)
  assert.equal(selected(meshes), 42)
  assert.equal(selected(fixtures.update([{ ...pane, index: 4 }])), 4)
  assert.deepEqual(fixtures.update([]), [])
  assert.ok(scene.children.every(m => !m.visible))
  fixtures.dispose()
  assert.equal(scene.children.length, 0)
})

test("close-up bounds cover the full swing without moving the camera", () => {
  for (const width of [0.05, 0.12, 0.9]) {
    const closed = openingPreview(frame("door", {}, width), 0, 0)
    for (const angle of [0, 45, 90]) for (const hinge of ["left", "right"]) {
      const preview = openingPreview(frame("door", { angle, hinge, side: "front" }, width), 0, 0)
      assert.equal(preview.radius, closed.radius)
      const center = new THREE.Vector3(0, preview.openings[0].wallHeight / 2, 0)
      const camera = new THREE.PerspectiveCamera(60, 1, 1, 5000)
      camera.position.set(0.36, 0.22, 1).setLength(preview.radius * 2.16).add(center)
      camera.lookAt(center)
      camera.updateMatrixWorld()
      for (const p of openingParts(preview.openings)) {
        for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
          const point = new THREE.Vector3(a * p.width / 2, b * p.height / 2, c * p.depth / 2)
            .applyAxisAngle(camera.up, p.angle).add(new THREE.Vector3(p.x, p.y, p.z)).project(camera)
          assert.ok(point.toArray().every(n => Math.abs(n) < 1))
        }
      }
    }
  }
})
