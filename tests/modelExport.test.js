import test from "node:test"
import assert from "node:assert/strict"
import {
  AnimationClip, BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Plane, VectorKeyframeTrack,
} from "three"
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js"
import { GLTFLoader, MeshoptDecoder, OBJLoader } from "three-stdlib"
import { exportModel } from "../src/components/modelExport.js"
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
