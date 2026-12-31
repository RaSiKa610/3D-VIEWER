import { BufferGeometry, Color, Group } from "three"
import { snapshotMaterials, slotKey } from "./materials.js"
import { metersPerUnit } from "./measurements.js"
import { glbType, magic, jsonTag, binTag, pad, pack } from "./glbContainer.js"

function paint(material, edit) {
  const pbr = material.pbrMetallicRoughness ??= {}
  if (edit.color) {
    const alpha = pbr.baseColorFactor?.[3] ?? 1
    pbr.baseColorFactor = [...new Color(edit.color).toArray(), alpha]
  }
  if (edit.roughness !== undefined) {
    pbr.roughnessFactor = edit.roughness
    pbr.metallicFactor = edit.metalness
    if (material.extensions?.KHR_materials_unlit) {
      delete material.extensions.KHR_materials_unlit
      if (!Object.keys(material.extensions).length) delete material.extensions
    }
  }
}

// Resolve nodes through the loader cache, not their display names. Repeated
// uses of one mesh may share both names and primitive definitions.
async function findPrimitives(json, parser) {
  const lookup = new Map()
  const pending = [...(json.scenes[json.scene ?? 0].nodes ?? [])]
  const seen = new Set()
  for (const index of pending) {
    if (seen.has(index)) continue
    seen.add(index)
    const def = json.nodes[index]
    if (def.children) pending.push(...def.children)
    if (def.mesh === undefined) continue
    const node = await parser.getDependency("node", index)
    const primitives = json.meshes[def.mesh].primitives
    // A camera, light or bone can wrap the mesh in an extra container.
    const mesh = node.isBone || def.camera !== undefined || def.extensions?.KHR_lights_punctual
      ? node.children[0] : node
    if (!mesh) continue
    primitives.forEach((_, primitive) => {
      const target = primitives.length === 1 ? mesh : mesh.children[primitive]
      if (target?.isMesh) lookup.set(target, { index, primitive })
    })
  }
  return lookup
}

// Rewrite only the JSON chunk. The original binary data, including rigging,
// animations, compressed geometry, textures and extension payloads, stays intact.
async function editedGlb(file, parser, edits) {
  const header = new DataView(await file.slice(0, 20).arrayBuffer())
  const end = 20 + header.getUint32(12, true)
  if (header.getUint32(0, true) !== magic || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== file.size || header.getUint32(16, true) !== jsonTag || end > file.size) {
    throw new Error("Export needs a valid GLB 2.0 file.")
  }
  const json = JSON.parse(await file.slice(20, end).text())
  for (const asset of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    if (asset.uri && !asset.uri.startsWith("data:")) throw new Error("Choose a GLB with embedded textures and buffers.")
  }
  if (!edits.targets.length) return new Blob([file], { type: glbType })
  const lookup = await findPrimitives(json, parser)
  const copies = new Map()
  const uses = new Map()
  for (const node of json.nodes) uses.set(node.mesh, (uses.get(node.mesh) ?? 0) + 1)
  json.materials ??= []
  for (const { mesh, key, slot } of edits.targets) {
    const hit = lookup.get(mesh)
    if (!hit || slot !== 0) throw new Error("Could not match an edited part to its GLB material.")
    const node = json.nodes[hit.index]
    if (!copies.has(node)) {
      const original = json.meshes[node.mesh]
      if (uses.get(node.mesh) > 1) {
        const copy = structuredClone(original)
        node.mesh = json.meshes.push(copy) - 1
      }
      copies.set(node, json.meshes[node.mesh])
    }
    const primitive = copies.get(node).primitives[hit.primitive]
    const material = structuredClone(json.materials[primitive.material] ?? {})
    paint(material, edits.values.get(key))
    primitive.material = json.materials.push(material) - 1
  }
  return pack(json, file.slice(end))
}

// The static OBJ and sample loaders only use TRS transforms. Exploded view
// offsets live in local matrices and the normalizing fit lives on a parent.
// Recompose the original TRS on a detached tree, sharing the vertex arrays.
function staticCopy(model, edits, scale) {
  const materialFor = snapshotMaterials(model, edits)
  function copy(node) {
    const clone = node.clone(false)
    clone.matrixAutoUpdate = true
    if (node.geometry) {
      // GLTFExporter can temporarily replace indices and normal attributes.
      const geometry = new BufferGeometry()
      geometry.attributes = { ...node.geometry.attributes }
      geometry.index = node.geometry.index
      geometry.groups = node.geometry.groups.slice()
      clone.geometry = geometry
    }
    if (model.slots.has(node)) clone.material = materialFor(node)
    for (const child of node.children) clone.add(copy(child))
    return clone
  }
  const root = new Group()
  root.scale.setScalar(scale)
  root.add(copy(model.object))
  return root
}

// The large OBJ loader produces one indexed mesh. Stream its three typed
// array views into a Blob without expanding faces or cloning the geometry.
async function scanGlb(upload, model, edits, scale, compressed) {
  const { positions, normals, indices } = upload.geometry
  const mesh = model.object
  const { min, max } = mesh.geometry.boundingBox
  const { material } = model.slots.get(mesh)[0]
  const pbr = { baseColorFactor: [...material.color.toArray(), 1],
    roughnessFactor: material.roughness, metallicFactor: material.metalness }
  const finish = { doubleSided: true, pbrMetallicRoughness: pbr }
  paint(finish, edits.values.get(slotKey(mesh, 0)) ?? {})
  const json = {
    asset: { version: "2.0", generator: "Bluaxoon Studio" }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, scale: [scale, scale, scale] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [finish],
    accessors: [
      { bufferView: 0, componentType: 5126, type: "VEC3", count: positions.length / 3,
        min: min.toArray(), max: max.toArray() },
      { bufferView: 1, componentType: 5126, type: "VEC3", count: normals.length / 3 },
      { bufferView: 2, componentType: 5125, type: "SCALAR", count: indices.length },
    ],
    bufferViews: [], buffers: [],
  }
  const extension = "EXT_meshopt_compression"
  let encoder
  if (compressed) {
    encoder = (await import("meshoptimizer/encoder")).MeshoptEncoder
    if (!encoder.supported) throw new Error("Compression is unavailable here. Choose Standard GLB.")
    await encoder.ready
    json.extensionsRequired = json.extensionsUsed = [extension]
  }
  const parts = []
  let offset = 0, length = 0
  for (const array of [positions, normals, indices]) {
    const indexed = array === indices
    const view = { buffer: compressed ? 1 : 0, byteLength: array.byteLength, byteOffset: offset,
      target: indexed ? 34963 : 34962 }
    offset += array.byteLength
    let bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
    if (compressed) {
      const mode = indexed ? "TRIANGLES" : "ATTRIBUTES"
      const byteStride = indexed ? 4 : 12
      const count = bytes.byteLength / byteStride
      bytes = encoder.encodeGltfBuffer(bytes, count, byteStride, mode)
      view.extensions = { [extension]: { buffer: 0, byteOffset: length, byteLength: bytes.length,
        count, byteStride, mode } }
    }
    json.bufferViews.push(view)
    parts.push(bytes, new Uint8Array(pad(bytes.length)))
    length += bytes.length + pad(bytes.length)
  }
  json.buffers.push({ byteLength: length })
  if (compressed) json.buffers.push({ byteLength: offset, extensions: { [extension]: { fallback: true } } })
  const prefix = new DataView(new ArrayBuffer(8))
  prefix.setUint32(0, length, true)
  prefix.setUint32(4, binTag, true)
  return pack(json, new Blob([prefix, ...parts]))
}

async function standardExport(upload, model, edits, unit) {
  if (upload.format === "glb") return editedGlb(upload.source, model.parser, edits)
  const scale = metersPerUnit[unit]
  if (typeof scale !== "number") throw new Error("Choose a valid file unit.")
  if (upload.geometry) return scanGlb(upload, model, edits, scale, false)
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js")
  let scene
  if (upload.format === "fbx") {
    const { assembledMeshes } = await import("./arModel.js")
    scene = assembledMeshes(model, edits)
    scene.scale.setScalar(scale)
  } else scene = staticCopy(model, edits, scale)
  const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false })
  if (!bytes?.byteLength) throw new Error("Could not create a GLB. Try a smaller model.")
  return new Blob([bytes], { type: glbType })
}

// Dense scans already have a streaming encoder. Keep that path for compact
// scans to avoid allocating a second complete uncompressed binary buffer.
export async function prepareExport(upload, model, edits, options = {}) {
  const { unit = "m", compressed = false, ratio = 1, optimize, signal } = options
  if (compressed && upload.geometry && ratio === 1) {
    const scale = metersPerUnit[unit]
    if (typeof scale !== "number") throw new Error("Choose a valid file unit.")
    const { positions, normals, indices } = upload.geometry
    const originalSize = positions.byteLength + normals.byteLength + indices.byteLength
    const file = await scanGlb(upload, model, edits, scale, true)
    return { file, originalSize, approximate: true, compressed: true,
      before: indices.length / 3, after: indices.length / 3 }
  }
  const file = await standardExport(upload, model, edits, unit)
  signal?.throwIfAborted()
  if (!compressed) return { file }
  const run = optimize ?? (await import("./optimizeGlb.js")).optimizeGlb
  return run(file, ratio, signal)
}

export async function exportModel(upload, model, edits, options) {
  return (await prepareExport(upload, model, edits, options)).file
}
