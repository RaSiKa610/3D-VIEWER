import test from "node:test"
import assert from "node:assert/strict"
import {
  Box3, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3,
} from "three"
import { OBJLoader } from "three-stdlib"
import { unzipSync, strFromU8 } from "three/examples/jsm/libs/fflate.module.js"
import { viewerModel } from "../src/components/modelUpload.js"
import { editSlot, emptyEdits } from "../src/components/materials.js"
import { arModel, quickLookFile } from "../src/components/arModel.js"
import { previewScale } from "../src/components/measurements.js"
import { runSession } from "../src/components/arSession.js"
import { headphones } from "../src/components/headphones.js"

function fixture() {
  const mesh = new Mesh(new BoxGeometry(4, 2, 1), new MeshStandardMaterial())
  mesh.position.set(10, -5, 1)
  const root = new Group().add(mesh)
  root.scale.setScalar(2)
  return { model: viewerModel(root, {}), mesh }
}

test("fit and file scale anchor the assembled model on its base and preserve viewer state", () => {
  const { model, mesh } = fixture()
  mesh.material.wireframe = true
  mesh.layers.disableAll()
  mesh.matrixAutoUpdate = false
  mesh.matrix.makeTranslation(30, 0, 0)
  const edits = editSlot(emptyEdits(), mesh, 0, { color: "#aa2244" })
  const preview = arModel(model, edits, "fit")
  const box = new Box3().setFromObject(preview, true)
  assert.deepEqual(box.min.toArray(), [-0.25, 0, -0.0625])
  assert.deepEqual(box.max.toArray(), [0.25, 0.25, 0.0625])
  const part = preview.children[0].children[0]
  assert.equal(part.matrix.elements[12], 20)
  assert.equal(part.material.color.getHexString(), "aa2244")
  assert.equal(part.material.wireframe, false)
  assert.equal(mesh.material.wireframe, true)
  assert.equal(mesh.matrix.elements[12], 30)
  assert.equal(mesh.material.color.getHexString(), "ffffff")
  const scaled = new Box3().setFromObject(arModel(model, edits, "cm"), true)
  assert.ok(Math.abs(scaled.getSize(new Vector3()).x - 0.08) < 1e-6)
  assert.throws(() => previewScale([0, 0, 0], "fit"))
  assert.equal(previewScale([2, 1, 0], "small"), 0.1)
  assert.throws(() => previewScale([1, 2, 3], "bad"))
})

test("instanced GLB parts keep individual transforms and colors", () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2)
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(2, 0, 0))
  mesh.setColorAt(1, mesh.material.color.clone().set("#ff0000"))
  const preview = arModel(viewerModel(mesh, {}), emptyEdits(), "m")
  const parts = preview.children[0].children
  assert.equal(parts.length, 2)
  assert.equal(parts[1].material.color.getHexString(), "ff0000")
  assert.equal(parts[0].material.color.getHexString(), "ffffff")
  assert.equal(parts[1].matrix.elements[12], 2)
})

test("Quick Look packages a multi-material OBJ and the headphones as anchored USDZ", async () => {
  const obj = new OBJLoader().parse("o Panel\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nusemtl a\nf 1 2 3\nusemtl b\nf 3 4 1")
  for (const root of [obj, headphones("#ff7139")]) {
    const model = viewerModel(root)
    const blob = await quickLookFile(model, emptyEdits(), "fit")
    assert.equal(blob.type, "model/vnd.usdz+zip")
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const scene = strFromU8(files["model.usda"])
    assert.match(scene, /metersPerUnit = 1/)
    assert.match(scene, /alignment = "horizontal"/)
    assert.equal(scene.match(/rel material:binding/g).length, root === obj ? 2 : model.stats.meshCount)
    assert.ok(Object.keys(files).filter(k => k.startsWith("geometries/")).length >= 2)
  }
  await assert.rejects(quickLookFile({ stats: { triangleCount: 2000000 } }), /simplify/)
})

function mockXR() {
  const session = new EventTarget()
  let loop, cancelled = false, disposed = false
  session.end = async () => { session.dispatchEvent(new Event("end")) }
  session.requestReferenceSpace = async type => ({ type })
  session.requestHitTestSource = async () => ({ cancel() { cancelled = true } })
  const renderer = {
    xr: { setReferenceSpaceType() {}, setSession: async () => {}, getReferenceSpace() {} },
    setAnimationLoop(callback) { loop = callback },
    render() {}, dispose() { disposed = true }, forceContextLoss() {},
  }
  const options = { ...fixture(), unit: "fit", edits: emptyEdits(), controls: {}, overlay: new EventTarget(), hint() {} }
  return { session, options, renderer, loop: () => loop, cleaned: () => cancelled && disposed && !loop }
}

test("XR ignores walls, places and moves on taps, and releases hit tests on exit", async () => {
  const xr = mockXR()
  const { session, options, renderer } = xr
  const done = runSession(session, options, () => renderer)
  await new Promise(resolve => setTimeout(resolve, 0))
  const { placement } = options.controls.current
  function tap(matrix) {
    xr.loop()(0, { getHitTestResults: () => [{ getPose: () => ({ transform: { matrix: matrix.elements } }) }] })
    session.dispatchEvent(new Event("select"))
  }
  tap(new Matrix4().makeRotationX(Math.PI / 2))
  assert.equal(placement.visible, false)
  tap(new Matrix4().makeTranslation(1, 0, -2))
  assert.equal(placement.visible, true)
  assert.deepEqual(placement.position.toArray(), [1, 0, -2])
  tap(new Matrix4().makeTranslation(3, 0, -1))
  assert.deepEqual(placement.position.toArray(), [3, 0, -1])
  await session.end()
  await done
  assert.ok(xr.cleaned())
  assert.equal(options.controls.current, null)
})

test("XR setup failure ends the session and releases controls", async () => {
  const { session, renderer, options } = mockXR()
  let ended = false
  session.addEventListener("end", () => { ended = true })
  session.requestHitTestSource = async () => { throw new Error("No tracking") }
  await assert.rejects(runSession(session, options, () => renderer), /No tracking/)
  assert.ok(ended)
  assert.equal(options.controls.current, null)
})
