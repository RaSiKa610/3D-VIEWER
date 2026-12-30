import test from "node:test"
import assert from "node:assert/strict"
import {
  BackSide, BoxGeometry, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial,
  Plane, Raycaster, Vector3,
} from "three"
import { attachSection, sectionAxes, startSection, updateSection } from "../src/components/crossSection.js"
import { pickPoint } from "../src/components/measurements.js"
import { measureModel } from "../src/components/modelUpload.js"
import { highlightMesh } from "../src/components/viewerControls.js"

test("each cut uses centered fitted bounds and Flip keeps the boundary in place", () => {
  const mesh = new Mesh(new BoxGeometry(80, 20, 40))
  mesh.position.set(30, -20, 500)
  const { stats } = measureModel(mesh)
  const plane = new Plane()
  for (const [i, axis] of sectionAxes.entries()) {
    const extent = stats.size[i] * stats.scale
    const point = new Vector3().setComponent(i, extent / 4)
    for (const flipped of [false, true]) {
      updateSection(plane, stats, { axis, position: 75, flipped })
      assert.ok(Math.abs(plane.distanceToPoint(point)) < 1e-10)
      assert.equal(plane.distanceToPoint(new Vector3()) < 0, flipped)
      for (const position of [0, 100]) {
        updateSection(plane, stats, { axis, position, flipped })
        for (const edge of [-extent / 2, extent / 2]) {
          const side = plane.distanceToPoint(new Vector3().setComponent(i, edge))
          assert.equal(side > 0, flipped ? position === 0 : position === 100)
        }
      }
    }
  }
})

test("flat models open on a usable axis", () => {
  assert.equal(startSection({ size: [4, 3, 0] }).axis, "x")
  assert.equal(startSection({ size: [0, 3, 0] }).axis, "y")
  assert.equal(startSection({ size: [4, 3, 1] }).axis, "z")
})

test("a ray through a clipped shell picks the exposed back of the same mesh", () => {
  const box = new Mesh(new BoxGeometry(2, 2, 2))
  const { stats } = measureModel(box)
  const ray = new Raycaster(new Vector3(0.1, 0.2, 3), new Vector3(0, 0, -1))
  const hits = () => ray.intersectObject(box).map(hit => hit.point.z)
  const plane = new Plane()
  const section = startSection(stats)
  const renderer = { localClippingEnabled: false }
  assert.deepEqual(hits(), [1])
  const restore = attachSection(box, renderer, plane)
  updateSection(plane, stats, section)
  assert.equal(renderer.localClippingEnabled, true)
  assert.deepEqual(hits(), [-1])
  updateSection(plane, stats, { ...section, flipped: true })
  assert.deepEqual(hits(), [1])
  updateSection(plane, stats, { ...section, position: 0 })
  assert.deepEqual(hits(), [])
  restore()
  assert.equal(Object.hasOwn(box, "raycast"), false)
  assert.equal(renderer.localClippingEnabled, false)
  assert.deepEqual(hits(), [1])
})

test("selection follows the same plane and shared material state is restored on exit", () => {
  const a = new MeshBasicMaterial()
  const b = new MeshBasicMaterial({ side: BackSide, polygonOffset: true, polygonOffsetUnits: -4 })
  const original = [new Plane()]
  b.clippingPlanes = original
  const box = new Mesh(new BoxGeometry(), [a, b, a])
  const other = new Mesh(box.geometry, a)
  const root = new Group().add(box, other)
  const custom = other.raycast.bind(other)
  other.raycast = custom
  const renderer = { localClippingEnabled: true }
  const plane = new Plane()
  const restore = attachSection(root, renderer, plane)
  assert.equal(a.side, DoubleSide)
  assert.equal(b.side, DoubleSide)
  assert.equal(b.polygonOffsetUnits, -4)
  const unhighlight = highlightMesh(box)
  assert.equal(box.material[0].clippingPlanes[0], plane)
  assert.equal(box.material[1].clippingPlanes[0], plane)
  unhighlight()
  restore()
  assert.equal(renderer.localClippingEnabled, true)
  assert.equal(box.material[0], other.material)
  assert.equal(a.side, FrontSide)
  assert.equal(a.clippingPlanes, null)
  assert.equal(a.polygonOffset, false)
  assert.equal(b.clippingPlanes, original)
  assert.equal(b.side, BackSide)
  assert.equal(other.raycast, custom)
})

test("snapping skips a closer vertex on the hidden side of the cut", () => {
  const mesh = new Mesh(new BoxGeometry())
  const hit = { object: mesh, face: { a: 0, b: 1, c: 2 }, point: new Vector3(0.5, 0.5, 0.45) }
  const plane = new Plane(new Vector3(0, 0, -1), 0.46)
  assert.equal(pickPoint(hit, true).z, 0.5)
  assert.equal(pickPoint(hit, true, plane).z, -0.5)
  assert.deepEqual(pickPoint(hit, false, plane), hit.point)
})
