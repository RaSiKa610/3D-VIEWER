import test from "node:test"
import assert from "node:assert/strict"
import {
  BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PlaneGeometry, SphereGeometry, Vector3,
} from "three"
import { measureSurfaces } from "../src/components/solidMeasurements.js"
import { angleArc, surfaceLabel, visibleMeshes } from "../src/components/measurements.js"
import { viewerModel } from "../src/components/modelUpload.js"
import { saveProject, loadProject } from "../src/components/projects.js"
import { emptyEdits } from "../src/components/materials.js"
import { screenshotCanvas } from "../src/components/annotations.js"

async function read(root, mode) {
  const model = viewerModel(root)
  return (await measureSurfaces(model, [...model.labels.keys()], mode)).value
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + " should be " + expected)
}

test("box measurements preserve authored transforms and ignore viewer fit and exploded offsets", async () => {
  const block = new Mesh(new BoxGeometry())
  block.scale.set(-2, 3, 4)
  block.position.set(1e6, 2, -1e5)
  const root = new Group().add(block)
  root.rotation.set(0.3, 0.42, 1.1)
  const model = viewerModel(root)
  const frame = new Group().add(root)
  frame.scale.setScalar(model.stats.scale)
  frame.position.set(4, 7, 11)
  block.matrixAutoUpdate = false
  block.matrix.makeTranslation(40, 30, 20)
  const before = block.matrix.clone()
  near((await measureSurfaces(model, [block], "area")).value, 52)
  near((await measureSurfaces(model, [block], "volume")).value, 24)
  assert.deepEqual(block.matrix, before)
})

test("flat triangles retain area while gaps, duplicate faces and wrong winding block volume", async () => {
  const plane = new Mesh(new PlaneGeometry(3, 7))
  near(await read(plane, "area"), 21)
  assert.equal(await read(plane, "volume"), null)
  for (const problem of ["gap", "duplicate", "winding"]) {
    const geometry = new BoxGeometry()
    const indices = Array.from(geometry.index.array)
    if (problem === "gap") indices.splice(0, 3)
    if (problem === "duplicate") indices.push(...indices.slice(0, 3))
    if (problem === "winding") [indices[0], indices[1]] = [indices[1], indices[0]]
    geometry.setIndex(indices)
    assert.equal(await read(new Mesh(geometry), "volume"), null)
  }
})

test("triangle soup, seams and mirrored instances are measured without cancellation", async () => {
  const cube = new Mesh(new BoxGeometry().toNonIndexed())
  near(await read(cube, "volume"), 1)
  const sphere = new Mesh(new SphereGeometry(2, 64, 48))
  const volume = await read(sphere, "volume")
  assert.ok(volume > 33 && volume < 34)
  const pair = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2)
  pair.setMatrixAt(0, new Matrix4().makeTranslation(200, 500, 100))
  pair.setMatrixAt(1, new Matrix4().makeScale(-2, 3, 4))
  near(await read(pair, "area"), 58)
  near(await read(pair, "volume"), 25)
})

test("visible parts, isolation, picked mesh and cancelled work", async () => {
  const box = new Mesh(new BoxGeometry(2, 3, 4))
  const plane = new Mesh(new PlaneGeometry(2, 2))
  plane.name = "Open panel"
  const model = viewerModel(new Group().add(box, plane))
  const meshes = visibleMeshes(model, { hidden: [], isolated: null })
  const measure = (parts, mode) => measureSurfaces(model, parts, mode)
  near((await measure(meshes, "area")).value, 56)
  assert.deepEqual(await measure(meshes, "volume"), { value: null, invalid: plane.name })
  const hidden = visibleMeshes(model, { hidden: [{ mesh: plane }], isolated: null })
  near((await measure(hidden, "volume")).value, 24)
  const isolated = visibleMeshes(model, { hidden: [], isolated: { mesh: plane } })
  near((await measure(isolated, "area")).value, 4)
  await assert.rejects(measureSurfaces(model, meshes, "area", AbortSignal.abort()), { name: "AbortError" })
})

test("unit conversion uses square and cubic scale and supports unknown file units", () => {
  const units = { source: "mm", display: "cm" }
  assert.equal(surfaceLabel(100, "area", units), "1 cm²")
  assert.equal(surfaceLabel(1000, "volume", units), "1 cm³")
  assert.equal(surfaceLabel(1, "volume", { source: "ft", display: "in" }), "1728 in³")
  assert.equal(surfaceLabel(12.5, "area", { source: "", display: "" }), "12.5 units²")
})

test("angle arc lies in the picked plane and handles incomplete and straight angles", () => {
  const a = new Vector3(4, 1, 0), b = new Vector3(1, 1, 0), c = new Vector3(1, 1, 2)
  const arc = angleArc([a, b, c])
  near(arc[0].x, 1.48)
  near(arc.at(-1).z, 0.48)
  for (const p of arc) {
    near(p.y, 1)
    near(p.distanceTo(b), 0.48)
  }
  assert.equal(angleArc([a, b]), null)
  assert.equal(angleArc([a, b, new Vector3(0, 1, 0)]), null)
})

test("project restore maps measurement scope to new meshes and rejects forged references", async () => {
  const upload = { sample: "#ff681c", name: "Example" }
  const make = () => viewerModel(new Group().add(new Mesh(new BoxGeometry()), new Mesh(new BoxGeometry(2, 3, 4))))
  const model = make(), fresh = make()
  const state = {
    position: [3, 2, -1], target: [0, 0, 0], time: null, playing: true, locked: true,
    wireframe: false, environment: "local", spread: null, axis: "auto", section: null,
    parts: { hidden: [], isolated: null }, labels: [], showLabels: true, edits: emptyEdits(),
    units: { source: "", display: "" }, snap: false,
  }
  for (const mode of ["area", "volume"]) {
    const file = await saveProject(upload, model, { ...state, measure: { mode, points: [], mesh: model.object.children[1] } })
    const restored = await loadProject(file, upload, fresh)
    assert.equal(restored.measure.mode, mode)
    assert.equal(restored.measure.mesh, fresh.object.children[1])
    const data = JSON.parse(await file.text())
    data.measure.mesh = 200
    await assert.rejects(loadProject(new Blob([JSON.stringify(data)]), upload, fresh), /Invalid/)
  }
})

test("screenshots include the area reading and measured part name", () => {
  const text = []
  const context = { drawImage() {}, fillRect() {}, scale() {}, fillText(value) { text.push(value) } }
  const result = { getContext: () => context }
  const model = { width: 800, height: 600, clientWidth: 400, ownerDocument: { createElement: () => result } }
  screenshotCanvas(model, null, { label: "Surface area · 52 m²", scope: "Box" })
  assert.deepEqual(text, ["Surface area · 52 m²", "Box"])
})
