import test from "node:test"
import assert from "node:assert/strict"
import { BoxGeometry, Mesh } from "three"
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js"
import { PLYExporter } from "three/examples/jsm/exporters/PLYExporter.js"
import { GLTFLoader } from "three-stdlib"
import { createUpload, viewerModel, measureModel } from "../src/components/modelUpload.js"
import { modelAccept, modelName, hasSourceUnits } from "../src/components/modelFormats.js"
import { readAdditionalModel, EmbeddedTextures } from "../src/components/additionalModels.js"
import { editSlot, emptyEdits } from "../src/components/materials.js"
import { exportModel } from "../src/components/modelExport.js"
import { loadProject, saveProject } from "../src/components/projects.js"

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const file = (name, data) => createUpload(new File([data], name))
const box = new Mesh(new BoxGeometry(2, 3, 4))
const fbx = `; FBX 7.4.0 project file
FBXHeaderExtension:  {
	FBXHeaderVersion: 1003
	FBXVersion: 7400
}
Objects:  {
	Geometry: 100, "Geometry::Crystal", "Mesh" {
		Vertices: *18 {
			a: 0,2,0,1,0,0,0,0,1,-1,0,0,0,0,-1,0,-1,0
		}
		PolygonVertexIndex: *24 {
			a: 0,2,-2,0,3,-3,0,4,-4,0,1,-5,5,1,-3,5,2,-4,5,3,-5,5,4,-2
		}
	}
	Model: 200, "Model::Crystal", "Mesh" {
		Version: 232
		Properties70:  {
			P: "Lcl Translation", "Lcl Translation", "", "A",1,0,0
		}
	}
	Material: 300, "Material::Amber", "" {
		Version: 102
		ShadingModel: "phong"
		Properties70:  {
			P: "DiffuseColor", "Color", "", "A",1,0.5,0.12
		}
	}
}
Connections:  {
	C: "OO",100,200
	C: "OO",200,0
	C: "OO",300,200
}
`
const ply = `ply
format ascii 1.0
element vertex 4
property float x
property float y
property float z
property uchar red
property uchar green
property uchar blue
element face 1
property list uchar int vertex_indices
end_header
0 0 0 255 0 0
2 0 0 0 255 0
2 1 0 0 0 255
0 1 0 255 255 255
4 0 1 2 3
`

test("new formats use File bytes directly and share the 30 MiB limit", () => {
  for (const format of ["stl", "ply", "fbx"]) {
    const name = "model.01." + format.toUpperCase()
    assert.ok(modelAccept.split(",").includes("." + format))
    assert.ok(hasSourceUnits(format))
    assert.equal(modelName(name), "model.01")
    const upload = file(name, "x")
    assert.equal(upload.format, format)
    assert.equal(upload.url, undefined)
    assert.equal(upload.source.name, name)
    assert.throws(() => createUpload({ name, size: 30 * 1024 * 1024 + 1 }), /30 MiB/)
  }
  assert.throws(() => file("bad.fbx.zip", "x"), /Choose a/)
})

test("binary STL and little- and big-endian PLY retain box geometry", async () => {
  const models = [
    file("box.STL", new STLExporter().parse(box, { binary: true })),
    ...[true, false].map(littleEndian => file("box.ply", new PLYExporter().parse(box, null, { binary: true, littleEndian }))),
  ]
  for (const upload of models) {
    const object = await readAdditionalModel(upload)
    const { stats } = measureModel(object)
    assert.deepEqual(stats.size, [2, 3, 4])
    assert.equal(stats.triangleCount, 12)
    assert.equal(object.name, "box")
  }
})

test("multiple ASCII STL solids have distinct names, bounds and editable materials", async () => {
  const body = new STLExporter().parse(box)
  const data = body.replace("solid exported", "solid First") + "\n" + body.replace("solid exported", "solid Second")
  const object = await readAdditionalModel(file("pair.stl", data))
  const model = viewerModel(object)
  assert.deepEqual([...model.labels.values()], ["First", "Second"])
  assert.equal(model.stats.triangleCount, 24)
  const [a, b] = object.children
  assert.notEqual(a.material, b.material)
  assert.equal(a.geometry.attributes.position.array.buffer, b.geometry.attributes.position.array.buffer)
})

test("PLY quads and point-only scans retain colors without inventing surfaces", async () => {
  const surface = await readAdditionalModel(file("mesh.ply", ply))
  assert.equal(surface.material.vertexColors, true)
  assert.equal(surface.geometry.attributes.normal.count, 4)
  assert.equal(measureModel(surface).stats.triangleCount, 2)
  const upload = file("points.ply", ply.replace("element face 1", "element face 0").replace("4 0 1 2 3", ""))
  const points = await readAdditionalModel(upload)
  assert.ok(points.isPoints && points.material.vertexColors)
  const model = viewerModel(points)
  assert.equal(model.stats.meshCount, 0)
  assert.equal(model.stats.vertexCount, 4)
  assert.equal(model.stats.triangleCount, 0)
  const camera = { position: [2, 1, 4], target: [0, 0, 0], time: null, playing: true, locked: false,
    wireframe: false, environment: "local", spread: null, axis: "auto", section: null,
    parts: { hidden: [], isolated: null }, labels: [], showLabels: true, edits: emptyEdits(),
    measure: null, units: { source: "", display: "" }, snap: false }
  const saved = await saveProject(upload, model, camera)
  assert.deepEqual((await loadProject(saved, upload, model)).position, camera.position)
})

test("FBX keeps its mesh transform and material and ignores external image paths", async () => {
  const object = await readAdditionalModel(file("Crystal.fbx", fbx))
  const mesh = object.children[0]
  assert.equal(mesh.name, "Crystal")
  assert.equal(mesh.position.x, 1)
  assert.equal(measureModel(object).stats.triangleCount, 8)
  assert.equal(mesh.material.color.getHexString(), "ff801f")
  const loader = new EmbeddedTextures()
  for (const url of ["https://example.invalid/image.jpg", "//example.invalid/texture.png", "textures/a.png", "file:///image.jpg"]) {
    assert.equal(loader.load(url).image, null)
  }
  assert.equal(loader.pending.length, 0)
})

test("STL, PLY and FBX edits export to GLB at the selected scale", async () => {
  for (const upload of [file("box.stl", new STLExporter().parse(box)), file("quad.ply", ply), file("gem.fbx", fbx)]) {
    const model = viewerModel(await readAdditionalModel(upload))
    const mesh = [...model.labels.keys()][0]
    const edits = editSlot(emptyEdits(), mesh, 0, { color: "#ff5500" })
    const blob = await exportModel(upload, model, edits, { unit: "cm" })
    const { scene } = await new GLTFLoader().parseAsync(await blob.arrayBuffer(), "")
    const reopened = viewerModel(scene)
    assert.equal(reopened.stats.triangleCount, model.stats.triangleCount)
    assert.equal([...reopened.labels.keys()][0].material.color.getHexString(), "ff5500")
    model.stats.size.forEach((n, i) => assert.ok(Math.abs(reopened.stats.size[i] - n * 0.01) < 0.00001))
    if (upload.format === "fbx") assert.ok(Math.abs(reopened.position[0] + 2 / 3) < 0.00001)
  }
})

test("invalid inputs fail cleanly and cancelled loads never return a scene", async () => {
  for (const extension of ["stl", "ply", "fbx"]) {
    await assert.rejects(readAdditionalModel(file("broken." + extension, "not geometry")))
  }
  await assert.rejects(readAdditionalModel(file("bad.ply", ply.replace("4 0 1 2 3", "4 0 1 2 40"))))
  await assert.rejects(readAdditionalModel(file("unsupported.ply", ply.replace("4 0 1 2 3", "5 0 1 2 3 0"))))
  const controller = new AbortController()
  controller.abort()
  assert.equal(await readAdditionalModel(file("gem.fbx", fbx), controller.signal), null)
})
