import { test } from "node:test"
import assert from "node:assert/strict"
import { readLargeObj } from "../src/components/largeObj.js"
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
  const { stats } = measureModel(object)
  assert.equal(stats.meshCount, 1)
  assert.equal(stats.vertexCount, 6)
  assert.equal(stats.triangleCount, 2)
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
  assert.throws(() => createUpload({ name: "huge.obj", size: 256 * 1024 * 1024 + 1 }), /256 MiB/)
  assert.throws(() => createUpload({ name: "huge.glb", size: 30 * 1024 * 1024 + 1 }), /30 MiB/)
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


test("a 148 MiB scan goes to the large file loader without allocating a blob URL", () => {
  const file = { name: "scan.OBJ", size: 154979433 }
  assert.deepEqual(createUpload(file), { name: file.name, format: "obj", file })
})

test("indexed loader keeps shared vertices and slash references across chunk boundaries", async () => {
  const header = "#".padEnd(1024 * 1024 - 4, " ") + "\n"
  const data = "v 0 0 0\r\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1/1 2/2 3/3 4/4"
  const progress = []
  const mesh = await readLargeObj(new Blob([header, data]), n => progress.push(n))
  assert.equal(mesh.positions.length, 12)
  assert.deepEqual([...mesh.indices], [0, 1, 2, 0, 2, 3])
  assert.deepEqual([...mesh.normals], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])
  assert.equal(progress.length, 2)
})

test("indexed loader supports negative indices and rejects broken references", async () => {
  const vertices = "v 0 0 0\nv 1 0 0\nv 0 1 0\n"
  const mesh = await readLargeObj(new Blob([vertices, "f -3//1 -2//1 -1//1"]))
  assert.deepEqual([...mesh.indices], [0, 1, 2])
  await assert.rejects(readLargeObj(new Blob([vertices, "f 1 2 5"])), /line 4/)
  await assert.rejects(readLargeObj(new Blob([vertices])), /No mesh faces/)
})
