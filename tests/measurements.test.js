import { test } from "node:test"
import assert from "node:assert/strict"
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Raycaster, Vector3,
} from "three"
import { OBJLoader } from "three-stdlib"
import { measureModel } from "../src/components/modelUpload.js"
import { addPoint, formatLength, measurementLabel, pickPoint } from "../src/components/measurements.js"

const modelUnits = { source: "", display: "" }

test("a 300 by 400 OBJ panel measures 500 across even after fitting and changing views", () => {
  const panel = new OBJLoader().parse([
    "v 100 200 10", "v 400 200 10", "v 400 600 10", "v 100 600 10",
    "f 1 2 3", "f 1 3 4",
  ].join("\n"))
  const { stats, position } = measureModel(panel)
  assert.deepEqual(stats.size, [300, 400, 0])
  const fit = new Group()
  fit.position.fromArray(position)
  fit.scale.setScalar(stats.scale)
  fit.add(panel)
  fit.updateMatrixWorld()
  const camera = new PerspectiveCamera(60, 1, 0.01, 100)
  const ray = new Raycaster()
  const points = []
  for (const sign of [-1, 1]) {
    camera.position.set(sign, 2, sign < 0 ? 7 : 4)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    const target = new Vector3(sign * 0.71, sign * 0.97, 0)
    ray.setFromCamera(target.clone().project(camera), camera)
    const [hit] = ray.intersectObject(panel)
    const unsnapped = pickPoint(hit, false)
    assert.ok(unsnapped.distanceTo(target) < 1e-9)
    assert.notEqual(unsnapped, hit.point)
    points.push(pickPoint(hit, true))
  }
  const measurement = { mode: "distance", points }
  assert.equal(measurementLabel(measurement, stats.scale, modelUnits), "500 units")
  assert.equal(measurementLabel(measurement, stats.scale, { source: "mm", display: "cm" }), "50 cm")
})

test("snapping respects nested node scale, orientation and per-instance transforms", () => {
  const root = new Group()
  root.scale.set(2, 3, 4)
  root.rotation.x = -Math.PI / 2
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 2)
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(3, 0, 0))
  root.add(mesh)
  const { stats } = measureModel(root)
  const fit = new Group()
  fit.scale.setScalar(stats.scale)
  fit.add(root)
  fit.updateMatrixWorld()
  const face = { a: 0, b: 2, c: 1 }
  const points = [0, 1].map(instanceId => {
    const point = new Vector3(0.5 + instanceId * 3, 0.49, 0.48).applyMatrix4(mesh.matrixWorld)
    const snapped = pickPoint({ object: mesh, point, face, instanceId }, true)
    assert.ok(snapped.distanceTo(point) < 0.1)
    return snapped
  })
  assert.equal(measurementLabel({ mode: "distance", points }, stats.scale, { source: "m", display: "mm" }), "6000 mm")
})

test("units respect OBJ source scale, GLB meters and very small details", () => {
  assert.equal(formatLength(12, { source: "in", display: "ft" }), "1")
  assert.equal(formatLength(0.0254, { source: "m", display: "in" }), "1")
  assert.equal(formatLength(2, { source: "ft", display: "mm" }), "609.6")
  assert.equal(formatLength(0.000001, modelUnits), "0.000001")
})

test("the middle pick defines a 3D angle and repeated picks cannot make zero-length legs", () => {
  const a = new Vector3(1, 0, 1)
  const b = new Vector3(0, 0, 0)
  const c = new Vector3(-1, 0, 1)
  let draft = addPoint({ mode: "angle", points: [] }, a)
  draft = addPoint(draft, b)
  draft = addPoint(draft, b.clone())
  assert.ok(draft.repeated)
  assert.equal(measurementLabel(draft, 2, modelUnits), "")
  const full = addPoint(draft, c)
  assert.equal(measurementLabel(full, 2, modelUnits), "90.0°")
  assert.deepEqual(full.points, [a, b, c])
  assert.deepEqual(addPoint(full, b).points, [b])
})

test("a new distance replaces the previous line and measurements do not mutate the points", () => {
  const a = new Vector3(0, 0, 0)
  const b = new Vector3(0, 0, 2)
  const draft = addPoint({ mode: "distance", points: [] }, a)
  assert.equal(measurementLabel(draft, 0.5, modelUnits), "")
  assert.equal(addPoint(draft, a).points.length, 1)
  const full = addPoint(draft, b)
  assert.equal(measurementLabel(full, 0.5, modelUnits), "4 units")
  assert.deepEqual(addPoint(full, b), { mode: "distance", points: [b] })
  assert.deepEqual(full.points, [a, b])
})
