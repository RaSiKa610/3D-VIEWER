import test from "node:test"
import assert from "node:assert/strict"
import {
  AnimationClip, BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Plane, PlaneGeometry, SphereGeometry, VectorKeyframeTrack,
} from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import { GLTFLoader, MeshoptDecoder, OBJLoader } from "three-stdlib"
import { exportModel, prepareExport } from "../src/components/modelExport.js"
import { optimizeGlb } from "../src/components/optimizeGlb.js"
import { viewerModel, setWireframe, measureModel } from "../src/components/modelUpload.js"
import { editSlot, emptyEdits } from "../src/components/materials.js"
import { highlightMesh } from "../src/components/viewerControls.js"
import { attachSection } from "../src/components/crossSection.js"
import { planExplosion } from "../src/components/explodedView.js"
import { readLargeObj } from "../src/components/largeObj.js"
import { headphones } from "../src/components/headphones.js"

// GLTFExporter uses FileReader in the browser. Node exposes the same bytes on Blob.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const loader = new GLTFLoader().setMeshoptDecoder(typeof MeshoptDecoder === "function" ? MeshoptDecoder() : MeshoptDecoder)
async function reopen(file) {
  assert.equal(file.type, "model/gltf-binary")
  const bytes = await file.arrayBuffer()
  const header = new DataView(bytes)
  assert.equal(header.getUint32(8, true), file.size)
  assert.equal(file.size % 4, 0)
  return loader.parseAsync(bytes, "")
}

const quad = "o Panel\nv 10 0 0\nv 20 0 0\nv 20 5 0\nv 10 5 0\nusemtl one\nf 1 2 3\nusemtl two\nf 3 4 1"
const finish = { color: "#397aff", roughness: 0.23, metalness: 0.85 }

test("Compact GLB preserves exact vertex attributes, index order, animation and edited material", async () => {
  const mesh = new Mesh(new SphereGeometry(1, 64, 32), new MeshStandardMaterial())
  mesh.name = "Ball"
  const clip = new AnimationClip("Slide", 1, [new VectorKeyframeTrack("Ball.position", [0, 1], [0, 0, 0, 1, 0, 0])])
  const source = new Blob([await new GLTFExporter().parseAsync(new Group().add(mesh),
    { binary: true, animations: [clip] })])
  const loaded = await loader.parseAsync(await source.arrayBuffer(), "")
  const model = viewerModel(loaded.scene, loaded.parser)
  const [part] = model.labels.keys()
  const edits = editSlot(emptyEdits(), part, 0, finish)
  const result = await prepareExport({ format: "glb", source }, model, edits, { compressed: true })
  assert.ok(result.compressed && result.file.size < result.originalSize)
  assert.equal(result.before, result.after)
  const out = await reopen(result.file)
  const [copy] = measureModel(out.scene).labels.keys()
  assert.equal(copy.material.color.getHexString(), "397aff")
  assert.deepEqual(copy.geometry.index.array, part.geometry.index.array)
  for (const key of ["position", "normal", "uv"]) {
    assert.deepEqual(copy.geometry.attributes[key].array, part.geometry.attributes[key].array)
  }
  assert.deepEqual(out.animations[0].tracks[0].values, clip.tracks[0].values)
  assert.equal((await optimizeGlb(result.file, 0.5)).file, result.file)
})

for (const indexed of [true, false]) {
  test("simplification keeps borders, UVs, scale and the source " + (indexed ? "indexed PLY" : "non-indexed STL"), async () => {
    const grid = new PlaneGeometry(50, 20, 40, 40)
    const geometry = indexed ? grid : grid.toNonIndexed()
    const source = geometry.attributes.position.array.slice()
    const mesh = new Mesh(geometry, new MeshStandardMaterial())
    const model = viewerModel(mesh)
    const result = await prepareExport({ format: indexed ? "ply" : "stl" }, model,
      editSlot(emptyEdits(), mesh, 0, finish), { compressed: true, unit: "cm", ratio: 0.5 })
    assert.ok(result.after < result.before && result.after > 0)
    assert.ok(result.file.size < result.originalSize)
    assert.deepEqual(geometry.attributes.position.array, source)
    assert.equal(!!geometry.index, indexed)
    const { scene } = await reopen(result.file)
    const { stats, labels } = measureModel(scene)
    assert.equal(stats.triangleCount, result.after)
    assert.deepEqual(stats.size, [0.5, 0.2, 0])
    const [part] = labels.keys()
    assert.equal(part.material.color.getHexString(), "397aff")
    const { position, uv } = part.geometry.attributes
    assert.ok(position.count < geometry.attributes.position.count)
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(position.getX(i) / 50 + 0.5 - uv.getX(i)) < 1e-6)
      assert.ok(Math.abs(position.getY(i) / 20 + 0.5 - uv.getY(i)) < 1e-6)
    }
  })
}

test("simplification skips morph targets while compressing without geometry loss", async () => {
  const geometry = new SphereGeometry(1, 48, 32)
  geometry.morphAttributes.position = [geometry.attributes.position.clone()]
  const mesh = new Mesh(geometry, new MeshStandardMaterial())
  const bytes = await new GLTFExporter().parseAsync(new Group().add(mesh), { binary: true })
  const result = await optimizeGlb(new Blob([bytes]), 0.25)
  assert.equal(result.before, result.after)
  assert.ok(result.compressed)
  const { scene } = await reopen(result.file)
  const [part] = measureModel(scene).labels.keys()
  assert.equal(part.geometry.morphAttributes.position[0].count, geometry.attributes.position.count)
})

test("tiny exports fall back to standard GLB and invalid optimization requests are rejected", async () => {
  const model = viewerModel(new OBJLoader().parse(quad))
  const file = await exportModel({ format: "obj" }, model, emptyEdits())
  const result = await optimizeGlb(file, 0.5)
  assert.equal(result.file, file)
  assert.equal(result.compressed, false)
  await assert.rejects(optimizeGlb(file, 0), /target/)
  await assert.rejects(optimizeGlb(file.slice(0, 20)), /GLB/)
  await assert.rejects(prepareExport({ format: "obj" }, model, emptyEdits(),
    { compressed: true, signal: AbortSignal.abort() }), { name: "AbortError" })
})

test("multi-slot OBJ retains scale, material edits and triangles without changing the live mesh", async () => {
  const original = new OBJLoader().parse(quad)
  const model = viewerModel(original)
  const mesh = original.children[0]
  const edits = editSlot(emptyEdits(), mesh, 1, finish)
  setWireframe(original, true)
  const undoCut = attachSection(original, {}, new Plane())
  const undoHighlight = highlightMesh(mesh)
  const live = mesh.material
  const file = await exportModel({ format: "obj" }, model, edits, { unit: "cm" })
  assert.equal(mesh.material, live)
  assert.equal(mesh.material[0].wireframe, true)
  assert.equal(mesh.geometry.index, null)
  const { scene } = await reopen(file)
  const { stats, labels } = measureModel(scene)
  assert.equal(stats.triangleCount, 2)
  assert.ok(Math.abs(stats.size[0] - 0.1) < 1e-7)
  const [first, second] = labels.keys()
  assert.equal(first.material.color.getHexString(), "ffffff")
  assert.equal(first.material.emissive.getHex(), 0)
  assert.equal(first.material.side, 0)
  assert.equal(second.material.color.getHexString(), "397aff")
  assert.equal(second.material.roughness, finish.roughness)
  assert.equal(second.material.metalness, finish.metalness)
  undoHighlight()
  undoCut()
})

test("the entire assembled sample exports without parent fit or temporary display changes", async () => {
  const root = headphones("#ff681c")
  const model = viewerModel(root)
  const [band] = model.labels.keys()
  const parent = new Group().add(root)
  parent.scale.setScalar(model.scale)
  parent.position.fromArray(model.position)
  const layout = planExplosion(root, model.stats)
  layout.apply(0.7)
  const matrix = band.matrix.clone()
  band.layers.disableAll()
  const edits = editSlot(emptyEdits(), band, 0, finish)
  const file = await exportModel({ sample: "#ff681c" }, model, edits)
  const { scene } = await reopen(file)
  const { stats, labels } = measureModel(scene)
  assert.equal(stats.meshCount, model.stats.meshCount)
  assert.equal(stats.triangleCount, model.stats.triangleCount)
  stats.size.forEach((n, i) => assert.ok(Math.abs(n - model.stats.size[i]) < 1e-5))
  assert.equal([...labels.keys()][0].material.color.getHexString(), "397aff")
  assert.deepEqual(band.matrix, matrix)
  assert.equal(band.layers.mask, 0)
  assert.equal(root.parent, parent)
})

test("edited GLB preserves shared instances, original binary, transparency and animation", async () => {
  const geo = new BoxGeometry()
  const material = new MeshBasicMaterial({ color: "#cc2244", opacity: 0.6, transparent: true })
  const a = new Mesh(geo, material), b = new Mesh(geo, material)
  a.name = "First"
  b.name = "Second"
  const scene = new Group().add(a, b)
  const clip = new AnimationClip("Slide", 1, [new VectorKeyframeTrack("First.position", [0, 1], [0, 0, 0, 1, 0, 0])])
  const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip] })
  const upload = { format: "glb", source: new Blob([bytes]) }
  const parsed = await loader.parseAsync(bytes, "")
  const model = viewerModel(parsed.scene, parsed.parser)
  const [first, second] = model.labels.keys()
  const same = await exportModel(upload, model, emptyEdits())
  assert.deepEqual(await same.arrayBuffer(), bytes)
  const edits = editSlot(emptyEdits(), second, 0, finish)
  const file = await exportModel(upload, model, edits)
  const binary = buffer => buffer.slice(20 + new DataView(buffer).getUint32(12, true))
  assert.deepEqual(binary(await file.arrayBuffer()), binary(bytes))
  const result = await reopen(file)
  const [x, y] = measureModel(result.scene).labels.keys()
  assert.equal(result.animations[0].name, "Slide")
  assert.equal(x.material.color.getHexString(), "cc2244")
  assert.equal(y.material.color.getHexString(), "397aff")
  assert.equal(y.material.opacity, 0.6)
  assert.equal(y.material.metalness, 0.85)
  assert.equal(first.material.color.getHexString(), "cc2244")
  assert.equal(second.material.color.getHexString(), "cc2244")
})

test("re-editing an exported multi-primitive GLB affects only the chosen primitive", async () => {
  const model = viewerModel(new OBJLoader().parse(quad))
  const source = await exportModel({ format: "obj" }, model, emptyEdits())
  const { scene, parser } = await reopen(source)
  const fresh = viewerModel(scene, parser)
  const edits = editSlot(emptyEdits(), [...fresh.labels.keys()][1], 0, finish)
  const file = await exportModel({ format: "glb", source }, fresh, edits)
  const result = await reopen(file)
  const colors = [...measureModel(result.scene).labels.keys()].map(mesh => mesh.material.color.getHexString())
  assert.deepEqual(colors, ["ffffff", "397aff"])
})

for (const compressed of [false, true]) {
  test((compressed ? "compact" : "standard") + " scan GLB reopens with exact positions, normals, units and finish", async () => {
    const geometry = await readLargeObj(new Blob([quad]))
    const buffer = new BufferGeometry()
    buffer.setAttribute("position", new BufferAttribute(geometry.positions, 3))
    buffer.setAttribute("normal", new BufferAttribute(geometry.normals, 3))
    buffer.setIndex(new BufferAttribute(geometry.indices, 1))
    const mesh = new Mesh(buffer, new MeshStandardMaterial())
    mesh.rotation.x = -Math.PI / 2
    const model = viewerModel(mesh)
    const file = await exportModel({ format: "obj", geometry }, model,
      editSlot(emptyEdits(), mesh, 0, finish), { unit: "mm", compressed })
    const { scene } = await reopen(file)
    const { stats, labels } = measureModel(scene)
    const [out] = labels.keys()
    assert.equal(stats.triangleCount, 2)
    assert.deepEqual(stats.size, [0.01, 0.005, 0])
    assert.deepEqual(out.geometry.attributes.position.array, geometry.positions)
    assert.deepEqual(out.geometry.attributes.normal.array, geometry.normals)
    assert.equal(out.material.color.getHexString(), "397aff")
  })
}
