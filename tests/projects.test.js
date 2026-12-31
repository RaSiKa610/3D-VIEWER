import test from "node:test"
import assert from "node:assert/strict"
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Vector3 } from "three"
import { OBJLoader } from "three-stdlib"
import { saveProject, loadProject } from "../src/components/projects.js"
import { createUpload, measureModel } from "../src/components/modelUpload.js"
import { bindMaterials, editSlot, emptyEdits } from "../src/components/materials.js"
import { measurementLabel } from "../src/components/measurements.js"
import { headphones } from "../src/components/headphones.js"
import { defaultLighting } from "../src/components/lighting.js"

const sample = { name: "Studio headphones", sample: "#ff681c" }
const defaults = () => ({
  position: [3, 2, -1], target: [-0.1, 0.5, 0], time: null, playing: true,
  locked: true, wireframe: true, environment: "studio", spread: null, axis: "auto",
  section: null, parts: { hidden: [], isolated: null }, labels: [], showLabels: true,
  edits: emptyEdits(), measure: null, units: { source: "", display: "" }, snap: true,
})

function label(mesh) {
  return { id: 16, title: "Band", note: "Test fit", color: "#74ccff",
    anchor: { mesh, triangle: [0, 1, 2], weights: [0.3, 0.4, 0.3] } }
}

test("a compact project restores materials, visibility, camera and pins on fresh meshes", async () => {
  const model = measureModel(headphones(sample.sample))
  const [a, b, c] = model.labels.keys()
  const state = {
    ...defaults(), spread: 75, axis: "x", showLabels: false,
    parts: { hidden: [{ mesh: b }], isolated: { mesh: a } },
    labels: [label(c)],
    edits: editSlot(emptyEdits(), a, 0, { color: "#113399", roughness: 0.4, metalness: 1 }),
  }
  const file = await saveProject(sample, model, state)
  assert.ok(file.size < 1500)
  const fresh = measureModel(headphones(sample.sample))
  const [x, y, z] = fresh.labels.keys()
  const loaded = await loadProject(file, sample, fresh)
  assert.equal(loaded.parts.isolated.mesh, x)
  assert.equal(loaded.parts.hidden[0].mesh, y)
  assert.equal(loaded.parts.hidden[0].name, y.name)
  assert.equal(loaded.labels[0].anchor.mesh, z)
  assert.deepEqual(loaded.labels[0].anchor.weights, [0.3, 0.4, 0.3])
  assert.equal(loaded.labels[0].note, "Test fit")
  assert.equal(loaded.labels[0].id, 1)
  assert.equal(loaded.orthoZoom, undefined)
  const bound = bindMaterials(loaded.edits.targets)
  bound.update(loaded.edits.values)
  assert.equal(x.material.color.getHexString(), "113399")
  assert.equal(x.material.metalness, 1)
  bound.restore()
  assert.equal(await (await saveProject(sample, fresh, loaded)).text(), await file.text())
})

const obj = "o Panel\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nusemtl Red\nf 1 2 3\nusemtl Blue\nf 3 4 1"
test("projects restore custom lights and backgrounds and accept earlier files", async () => {
  const model = measureModel(headphones(sample.sample))
  const legacy = await saveProject(sample, model, defaults())
  assert.equal((await loadProject(legacy, sample, model)).lighting, undefined)
  const lighting = { ...defaultLighting, background: "gradient", tint: "#ffddee", angle: 275,
    shadow: 30, intensity: 175, exposure: 60 }
  const file = await saveProject(sample, model, { ...defaults(), lighting })
  assert.deepEqual((await loadProject(file, sample, model)).lighting, lighting)
  for (const patch of [{ angle: -1 }, { exposure: 0 }, { intensity: 301 }, { shadow: "42" },
    { background: "image" }, { tint: "#fff" }, { top: "url(example)" }, { bottom: null }]) {
    const invalid = await saveProject(sample, model, { ...defaults(), lighting: { ...lighting, ...patch } })
    await assert.rejects(loadProject(invalid, sample, model), /incompatible/)
  }
})

test("orthographic camera zoom survives project save, restore and re-export", async () => {
  const model = measureModel(headphones(sample.sample))
  const file = await saveProject(sample, model, { ...defaults(), orthoZoom: 2.75 })
  const loaded = await loadProject(file, sample, model)
  assert.equal(loaded.orthoZoom, 2.75)
  const again = await saveProject(sample, model, loaded)
  assert.deepEqual(JSON.parse(await again.text()), JSON.parse(await file.text()))
})

test("renamed OBJ restores a second material slot, cut and calibrated measurement", async t => {
  const original = createUpload(new File([obj], "panel.obj"))
  t.after(() => URL.revokeObjectURL(original.url))
  const model = measureModel(new OBJLoader().parse(obj))
  const [mesh] = model.labels.keys()
  const state = {
    ...defaults(), section: { axis: "x", position: 35, flipped: true },
    units: { source: "m", display: "mm" },
    measure: { mode: "distance", points: [new Vector3(), new Vector3(0, 1, 0)] },
    edits: editSlot(emptyEdits(), mesh, 1, { color: "#445566" }),
  }
  const file = await saveProject(original, model, state)
  const fresh = measureModel(new OBJLoader().parse(obj))
  const upload = { format: "obj", source: new File([obj], "renamed.obj") }
  const loaded = await loadProject(file, upload, fresh)
  assert.equal(loaded.edits.targets[0].slot, 1)
  assert.deepEqual(loaded.section, state.section)
  assert.equal(measurementLabel(loaded.measure, fresh.stats.scale, loaded.units), "500 mm")
  assert.ok(loaded.snap)
  assert.equal(await (await saveProject(original, fresh, loaded)).text(), await file.text())
})

test("different bytes in a later file chunk reject even same-name and same-size models", async () => {
  const model = measureModel(new Mesh(new BoxGeometry()))
  const prefix = new Uint8Array(4 * 1024 * 1024)
  const upload = end => ({ format: "obj", name: "a.obj", source: new File([prefix, end], "a.obj") })
  const file = await saveProject(upload("x"), model, defaults())
  assert.ok(file.size < 1000)
  await assert.rejects(loadProject(file, upload("y"), model), /Different model/)
})

test("GLB project retains the instance, paused pose and an unfinished angle", async () => {
  const upload = { name: "model.glb", format: "glb", source: new File(["glTF"], "model.glb") }
  const scene = () => measureModel(new Group().add(new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2)))
  const model = scene()
  const pin = label([...model.labels.keys()][0])
  pin.anchor.instanceId = 1
  const state = { ...defaults(), playing: false, time: 2.1, labels: [pin],
    units: { source: "m", display: "cm" }, measure: { mode: "angle", points: [new Vector3()] } }
  const file = await saveProject(upload, model, state)
  const loaded = await loadProject(file, upload, scene())
  assert.equal(loaded.time, 2.1)
  assert.equal(loaded.playing, false)
  assert.equal(loaded.labels[0].anchor.instanceId, 1)
  assert.deepEqual(loaded.measure, state.measure)
})

test("invalid references and corrupt project fields leave the scene untouched", async () => {
  const model = measureModel(headphones(sample.sample))
  const [mesh] = model.labels.keys()
  const original = mesh.material
  const file = await saveProject(sample, model, {
    ...defaults(), labels: [label(mesh)], edits: editSlot(emptyEdits(), mesh, 0, { color: "#113399" }),
  })
  for (const mutate of [
    data => { data.version = 3 },
    data => { data.hidden = [1, 1] },
    data => { data.isolated = 500 },
    data => { data.labels[0].anchor.triangle[0] = -1 },
    data => { data.labels[0].anchor.weights = [0, 0, 0] },
    data => { data.labels[0].anchor.instanceId = 2 },
    data => { data.materials[0].slot = 3 },
    data => { data.materials[0].color = "invalid" },
    data => { data.materials.push(data.materials[0]) },
    data => { data.view.position = [1, 2, null] },
    data => { data.view.orthoZoom = 0 },
    data => { data.view.orthoZoom = "large" },
    data => { data.view.environment = "random" },
    data => { data.view.units = { source: "bad", display: "m" } },
    data => { data.measure = { mode: "angle", points: [[1, 2]] } },
    data => { data.view.section = { axis: "y", position: -1, flipped: true } },
  ]) {
    const data = JSON.parse(await file.text())
    mutate(data)
    await assert.rejects(loadProject(new Blob([JSON.stringify(data)]), sample, model))
    assert.equal(mesh.material, original)
    assert.equal(mesh.visible, true)
  }
  await assert.rejects(loadProject(new Blob(["{"]), sample, model), /Could not read/)
  await assert.rejects(loadProject({ size: 3 * 1024 * 1024 }, sample, model), /2 MiB/)
  await assert.rejects(loadProject(file, { ...sample, sample: "#000000" }, model), /original finish/)
})
