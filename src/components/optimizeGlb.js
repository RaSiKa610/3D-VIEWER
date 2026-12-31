import { MeshoptEncoder } from "meshoptimizer/encoder"
import { binTag, magic, jsonTag, pad, pack } from "./glbContainer.js"

const extension = "EXT_meshopt_compression"
const compressedGeometry = [extension, "KHR_meshopt_compression", "KHR_draco_mesh_compression"]

function readGlb(buffer) {
  const data = new DataView(buffer)
  const word = offset => data.getUint32(offset, true)
  if (data.byteLength < 28 || word(0) !== magic || word(4) !== 2 || word(8) !== data.byteLength ||
      word(16) !== jsonTag || word(12) > data.byteLength - 28) throw new Error("Expected a binary GLB 2.0 model.")
  const end = 20 + word(12)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, word(12))))
  if (compressedGeometry.some(name => json.extensionsUsed?.includes(name))) return null
  if (json.buffers?.length !== 1 || json.buffers[0].uri || word(end + 4) !== binTag ||
      end + 8 + word(end) !== buffer.byteLength || word(end) < json.buffers[0].byteLength) {
    throw new Error("Optimization needs a GLB with a single embedded binary buffer. Choose Standard GLB.")
  }
  const views = json.bufferViews.map(view => {
    const offset = view.byteOffset ?? 0
    if (view.buffer !== 0 || !Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(view.byteLength) || view.byteLength < 1 ||
        offset + view.byteLength > json.buffers[0].byteLength) throw new Error("Invalid GLB buffer range.")
    return new Uint8Array(buffer, end + 8 + offset, view.byteLength)
  })
  return { json, views }
}

function triangleCount(json) {
  let count = 0
  const pending = [...(json.scenes?.[json.scene ?? 0]?.nodes ?? [])]
  const visited = new Set()
  for (const id of pending) {
    if (visited.has(id)) continue
    visited.add(id)
    const node = json.nodes[id]
    if (node.children) pending.push(...node.children)
    if (node.mesh == null) continue
    for (const primitive of json.meshes[node.mesh].primitives) {
      const n = json.accessors[primitive.indices ?? primitive.attributes.POSITION].count
      if ((primitive.mode ?? 4) === 4) count += Math.floor(n / 3)
      else if ([5, 6].includes(primitive.mode)) count += Math.max(0, n - 2)
    }
  }
  return count
}

// Only encode geometry streams. Images, animations, skins and other payloads
// retain their original bytes. INDICES keeps the exact order of face corners.
function streams(json) {
  const modes = new Map()
  function add(id, indexed) {
    const a = json.accessors[id]
    if (a.bufferView == null) return
    const view = json.bufferViews[a.bufferView]
    const stride = indexed ? ({ 5123: 2, 5125: 4 })[a.componentType] : view.byteStride ?? 4
    const old = modes.get(a.bufferView)
    const valid = stride && (!indexed ? stride <= 252 && stride % 4 === 0 : a.type === "SCALAR")
    modes.set(a.bufferView, valid && old !== null && (!old || (old.stride === stride && old.indexed === indexed))
      ? { stride, indexed } : null)
  }
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) {
      for (const id of Object.values(primitive.attributes)) add(id, false)
      if (primitive.indices != null) add(primitive.indices, true)
    }
  }
  return modes
}

function rebuild(json, views) {
  const modes = streams(json)
  const parts = []
  let length = 0, decoded = 0
  json.bufferViews.forEach((view, i) => {
    let bytes = views[i]
    const stream = modes.get(i)
    view.byteOffset = length
    view.byteLength = bytes.length
    if (stream && bytes.length >= 256 && bytes.length % stream.stride === 0 && !view.extensions) {
      const byteStride = stream.stride
      const mode = stream.indexed ? "INDICES" : "ATTRIBUTES"
      const count = bytes.length / byteStride
      const output = MeshoptEncoder.encodeGltfBuffer(bytes, count, byteStride, mode)
      if (output.length < bytes.length) {
        view.extensions = { [extension]: { buffer: 0, byteOffset: length, byteLength: output.length,
          count, byteStride, mode } }
        view.buffer = 1
        view.byteOffset = decoded
        decoded += bytes.length + pad(bytes.length)
        bytes = output
      }
    }
    parts.push(bytes, new Uint8Array(pad(bytes.length)))
    length += bytes.length + pad(bytes.length)
  })
  json.buffers[0].byteLength = length
  if (decoded) {
    json.buffers.push({ byteLength: decoded, extensions: { [extension]: { fallback: true } } })
    for (const key of ["extensionsUsed", "extensionsRequired"]) (json[key] ??= []).push(extension)
  }
  const prefix = new DataView(new ArrayBuffer(8))
  prefix.setUint32(0, length, true)
  prefix.setUint32(4, binTag, true)
  return { file: pack(json, new Blob([prefix, ...parts])), compressed: decoded > 0 }
}

export async function optimizeGlb(file, ratio = 1) {
  if (!(ratio > 0 && ratio <= 1)) throw new Error("Choose a valid triangle target.")
  const data = readGlb(await file.arrayBuffer())
  const original = { file, originalSize: file.size, compressed: false }
  if (!data) return { ...original, reason: "Geometry is already compressed. Kept the existing encoding." }
  const { json, views } = data
  const before = triangleCount(json)
  if (!MeshoptEncoder.supported) throw new Error("Compression is unavailable here. Choose Standard GLB.")
  await MeshoptEncoder.ready
  if (ratio < 1) {
    const { simplifyGlb } = await import("./simplifyGlb.js")
    await simplifyGlb(json, views, ratio)
  }
  const after = triangleCount(json)
  const result = rebuild(json, views)
  if (result.file.size >= file.size) {
    return { ...original, before, after: before, reason: "No size savings. Kept the standard export." }
  }
  return { ...result, originalSize: file.size, before, after }
}
