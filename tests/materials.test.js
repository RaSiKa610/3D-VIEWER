import test from "node:test"
import assert from "node:assert/strict"
import {
  BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, Plane, Texture,
} from "three"
import { OBJLoader } from "three-stdlib"
import { bindMaterials, editSlot, emptyEdits, resetPart } from "../src/components/materials.js"
import { highlightMesh } from "../src/components/viewerControls.js"
import { attachSection } from "../src/components/crossSection.js"

function apply(edits) {
  const binding = bindMaterials(edits.targets)
  binding.update(edits.values)
  return binding
}

test("tint changes one mesh without modifying shared finishes or duplicating texture data", () => {
  const texture = new Texture()
  const original = new MeshPhysicalMaterial({
    color: 0xff681c, map: texture, clearcoat: 0.8, roughness: 0.3, metalness: 0.4,
  })
  const left = new Mesh(new BoxGeometry(), original)
  const right = new Mesh(left.geometry, original)
  const edits = editSlot(emptyEdits(), left, 0, { color: "#09b989" })
  const binding = apply(edits)
  assert.equal(binding.originals.get(left), original)
  assert.equal(left.material.color.getHexString(), "09b989")
  assert.equal(right.material.color.getHexString(), "ff681c")
  assert.equal(left.material.map, texture)
  assert.equal(left.material.clearcoat, 0.8)
  assert.equal(left.material.metalness, 0.4)
  let disposed = 0
  left.material.addEventListener("dispose", () => disposed++)
  texture.addEventListener("dispose", () => assert.fail("shared texture was disposed"))
  binding.restore()
  assert.equal(disposed, 1)
  assert.equal(left.material, original)
})

test("sliders and swatches reuse the active material, including zero values", () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  const edits = editSlot(emptyEdits(), mesh, 0, { roughness: 0.23, metalness: 1 })
  const binding = apply(edits)
  const copy = mesh.material
  const black = editSlot(edits, mesh, 0, { color: "#000000" })
  const smooth = editSlot(black, mesh, 0, { roughness: 0, metalness: 0 })
  assert.equal(smooth.targets, edits.targets)
  binding.update(smooth.values)
  assert.equal(mesh.material, copy)
  assert.equal(copy.color.getHex(), 0)
  assert.equal(copy.roughness, 0)
  assert.equal(copy.metalness, 0)
  binding.restore()
})

test("OBJ slots stay independent when applying a finish after a color edit", () => {
  const mesh = new OBJLoader().parse(`o Sample
v -2 -1 0
v 0 -1 0
v 2 -1 0
v -2 1 0
v 0 1 0
v 2 1 0
usemtl Left
f 1 2 5 4
usemtl Right
f 2 3 6 5`).children[0]
  const original = mesh.material
  assert.equal(original.length, 2)
  const red = editSlot(emptyEdits(), mesh, 1, { color: "#ff0000" })
  const painted = apply(red)
  assert.ok(mesh.material[1].isMeshPhongMaterial)
  assert.equal(mesh.material[0], original[0])
  painted.restore()
  const metal = editSlot(red, mesh, 1, { roughness: 0.23, metalness: 1 })
  assert.notEqual(metal.targets, red.targets)
  const both = editSlot(metal, mesh, 0, { color: "#0000ff" })
  const binding = apply(both)
  assert.equal(mesh.material[0].color.getHexString(), "0000ff")
  assert.equal(mesh.material[1].color.getHexString(), "ff0000")
  assert.ok(mesh.material[1].isMeshStandardMaterial)
  assert.equal(mesh.material[1].name, "Right")
  binding.restore()
  assert.equal(mesh.material, original)
})

test("reset part clears all its slots but keeps other mesh edits", () => {
  const source = new MeshStandardMaterial()
  const a = new Mesh(new BoxGeometry(), [source, source])
  const b = new Mesh(a.geometry, source)
  let edits = editSlot(emptyEdits(), a, 0, { color: "#123456" })
  edits = editSlot(edits, a, 1, { color: "#abcdef" })
  edits = editSlot(edits, b, 0, { color: "#397aff" })
  const binding = apply(edits)
  assert.notEqual(a.material[0], a.material[1])
  binding.restore()
  const remaining = resetPart(edits, a)
  const next = apply(remaining)
  assert.equal(remaining.values.size, 1)
  assert.deepEqual(a.material, [source, source])
  assert.equal(b.material.color.getHexString(), "397aff")
  next.restore()
  assert.equal(b.material, source)
})

test("applying a finish to an unlit material preserves transparency and vertex colors", () => {
  const original = new MeshBasicMaterial({
    color: 0x123456, opacity: 0.5, transparent: true, vertexColors: true, side: DoubleSide,
  })
  const mesh = new Mesh(new BoxGeometry(), original)
  const binding = apply(editSlot(emptyEdits(), mesh, 0, { roughness: 0.9, metalness: 0 }))
  assert.equal(mesh.material.color.getHex(), 0x123456)
  assert.equal(mesh.material.opacity, 0.5)
  assert.ok(mesh.material.transparent && mesh.material.vertexColors)
  assert.equal(mesh.material.side, DoubleSide)
  binding.restore()
  assert.equal(mesh.material, original)
})

test("clipping, selection and teardown restore the original even with an active highlight", () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  const original = mesh.material
  const binding = apply(editSlot(emptyEdits(), mesh, 0, { color: "#009988" }))
  const plane = new Plane()
  const clearCut = attachSection(mesh, { localClippingEnabled: false }, plane)
  const unselect = highlightMesh(mesh)
  assert.equal(mesh.material.clippingPlanes[0], plane)
  binding.restore()
  clearCut()
  unselect()
  assert.equal(mesh.material, original)
  assert.equal(original.clippingPlanes, null)
})
