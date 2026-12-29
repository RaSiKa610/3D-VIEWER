import { test } from "node:test"
import assert from "node:assert/strict"
import { OBJLoader } from "three-stdlib"
import { createUpload, measureModel, setWireframe } from "../src/components/modelUpload.js"

const quad = `o Panel
v 10 0 0
v 20 0 0
v 20 5 0
v 10 5 0
usemtl one
f 1 2 3
usemtl two
f 1 3 4`

test("chooses OBJ from the original name even with an opaque URL", async t => {
  const upload = createUpload(new File([quad], "demo.panel.OBJ"))
  t.after(() => URL.revokeObjectURL(upload.url))
  assert.equal(upload.format, "obj")
  assert.equal(upload.name, "demo.panel.OBJ")
  assert.ok(upload.url.startsWith("blob:"))
  const object = new OBJLoader().parse(await (await fetch(upload.url)).text())
  assert.deepEqual(measureModel(object).stats, { meshCount: 1, vertexCount: 6 })
})

test("keeps GLB on the GLTF path", t => {
  const upload = createUpload(new File(["glTF"], "demo.GLB"))
  t.after(() => URL.revokeObjectURL(upload.url))
  assert.equal(upload.format, "glb")
})

test("rejects unsupported, empty and oversized files", () => {
  for (const name of ["demo.gltf", "obj", "demo.obj.exe", "image.png"]) {
    assert.throws(() => createUpload(new File(["abc"], name)), /Choose a/)
  }
  assert.throws(() => createUpload(new File([], "empty.obj")), /empty/)
  assert.throws(() => createUpload({ name: "huge.obj", size: 30 * 1024 * 1024 + 1 }), /30 MB/)
})

test("wireframe works on all material slots without changing size or center", () => {
  const object = new OBJLoader().parse(quad)
  const fit = measureModel(object)
  assert.equal(fit.scale, 0.2)
  assert.equal(fit.position[0], -3)
  assert.equal(fit.position[1], -0.5)
  assert.equal(object.children[0].material.length, 2)
  for (const enabled of [true, false, true]) {
    setWireframe(object, enabled)
    for (const mat of object.children[0].material) assert.equal(mat.wireframe, enabled)
    assert.deepEqual(measureModel(object), fit)
  }
})

test("empty and zero-size models don't get an infinite scale", () => {
  const loader = new OBJLoader()
  assert.throws(() => measureModel(loader.parse("# no geometry")), /No mesh/)
  assert.throws(() => measureModel(loader.parse("v 1 1 1\nf 1 1 1")), /Invalid model/)
})
