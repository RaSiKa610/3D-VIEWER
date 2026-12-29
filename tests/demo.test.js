import test from "node:test"
import assert from "node:assert/strict"
import { headphones, disposeHeadphones } from "../src/components/headphones.js"
import { measureModel, setWireframe } from "../src/components/modelUpload.js"

test("sample finishes keep the same framing and selectable parts", () => {
  let original
  for (const color of ["ff681c", "eee6d7", "48505b"]) {
    const sample = headphones("#" + color)
    const { labels, stats, scale, position } = measureModel(sample)
    assert.equal(sample.getObjectByName("Outer band").material.color.getHexString(), color)
    for (const name of ["Left ear cushion", "Right ear cushion"]) {
      assert.equal(labels.get(sample.getObjectByName(name)), name)
    }
    const frame = { stats, scale, position }
    original ??= frame
    assert.deepEqual(frame, original)
    for (const wire of [true, false]) {
      setWireframe(sample, wire)
      for (const mesh of labels.keys()) assert.equal(mesh.material.wireframe, wire)
    }
    disposeHeadphones(sample)
  }
})

test("replacing a sample releases each geometry and shared material once", () => {
  const sample = headphones("#ff681c")
  const counts = new Map()
  sample.traverse(mesh => {
    if (!mesh.isMesh) return
    for (const resource of [mesh.geometry, mesh.material]) {
      if (counts.has(resource)) continue
      counts.set(resource, 0)
      resource.addEventListener("dispose", () => counts.set(resource, counts.get(resource) + 1))
    }
  })
  disposeHeadphones(sample)
  assert.ok(counts.size > 0)
  for (const count of counts.values()) assert.equal(count, 1)
})
