import { MeshoptSimplifier } from "meshoptimizer/simplifier"

const types = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

// Only rewrite tightly packed, non-overlapping arrays. A view can contain
// multiple independent accessors, including ones that must remain untouched.
function packedArrays(json, views) {
  const streams = new Map()
  const excluded = new Set()
  for (const image of json.images ?? []) excluded.add(image.bufferView)
  for (const a of json.accessors) {
    const id = a.bufferView
    if (a.sparse) {
      excluded.add(a.sparse.indices.bufferView)
      excluded.add(a.sparse.values.bufferView)
    }
    if (id == null) continue
    const view = json.bufferViews[id]
    const Type = types[a.componentType]
    const size = sizes[a.type]
    const width = Type?.BYTES_PER_ELEMENT * size
    const start = a.byteOffset ?? 0
    const end = start + width * a.count
    if (!width || a.sparse || a.extensions || view.extensions || (view.byteStride && view.byteStride !== width) ||
        !Number.isSafeInteger(start) || start < 0 || (views[id].byteOffset + start) % Type.BYTES_PER_ELEMENT ||
        !Number.isSafeInteger(a.count) || a.count < 1 || end > views[id].length) {
      excluded.add(id)
      continue
    }
    const list = streams.get(id) ?? []
    list.push({ a, start, end, size, data: new Type(views[id].buffer, views[id].byteOffset + start, a.count * size) })
    streams.set(id, list)
  }
  const lookup = new Map()
  for (const [id, list] of streams) {
    list.sort((a, b) => a.start - b.start)
    if (excluded.has(id) || list.some((item, i) => i && item.start < list[i - 1].end)) {
      streams.delete(id)
    } else {
      for (const item of list) lookup.set(item.a, item)
    }
  }
  return { streams, lookup }
}

// Non-indexed OBJ and STL repeat corners. Weld only identical records so
// discontinuities in normals, texture coordinates and vertex colors survive.
function indexCorners(attributes, count) {
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(count * 2)))
  const indices = new Uint32Array(count)
  const mask = slots.length - 1
  const rows = attributes.map(({ data, size }) => ({
    bytes: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: size * data.BYTES_PER_ELEMENT,
  }))
  function equal(a, b) {
    for (const { bytes, width } of rows) {
      for (let k = 0; k < width; k++) if (bytes[a * width + k] !== bytes[b * width + k]) return false
    }
    return true
  }
  for (let i = 0; i < count; i++) {
    let hash = 2166136261
    for (const { bytes, width } of rows) {
      for (let k = 0; k < width; k++) hash = Math.imul(hash ^ bytes[i * width + k], 16777619)
    }
    let slot = hash & mask
    while (slots[slot] && !equal(slots[slot] - 1, i)) slot = (slot + 1) & mask
    if (!slots[slot]) slots[slot] = i + 1
    indices[i] = slots[slot] - 1
  }
  return indices
}

function replace(item, data) {
  const { a, size } = item
  item.output = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  a.count = data.length / size
  if (a.min || a.max) {
    a.min = Array(size).fill(Infinity)
    a.max = Array(size).fill(-Infinity)
    for (let i = 0; i < data.length; i++) {
      const j = i % size
      a.min[j] = Math.min(a.min[j], data[i])
      a.max[j] = Math.max(a.max[j], data[i])
    }
  }
}

function repack(list, original) {
  let cursor = 0
  for (const item of list) {
    cursor = Math.ceil(cursor / 4) * 4
    item.a.byteOffset = cursor
    cursor += item.output?.length ?? item.end - item.start
  }
  const result = new Uint8Array(cursor)
  for (const item of list) result.set(item.output ?? original.subarray(item.start, item.end), item.a.byteOffset)
  return result
}

export async function simplifyGlb(json, views, ratio) {
  if (!MeshoptSimplifier.supported) throw new Error("Simplification unavailable. Choose Compact GLB.")
  await MeshoptSimplifier.ready
  const { lookup, streams } = packedArrays(json, views)
  const uses = new Map()
  const countUse = id => uses.set(id, (uses.get(id) ?? 0) + 1)
  const primitives = json.meshes.flatMap(mesh => mesh.primitives)
  for (const p of primitives) {
    if (p.indices != null) countUse(p.indices)
    for (const attributes of [p.attributes, ...(p.targets ?? [])]) Object.values(attributes).forEach(countUse)
  }
  for (const clip of json.animations ?? []) {
    for (const sampler of clip.samplers) { countUse(sampler.input); countUse(sampler.output) }
  }
  for (const skin of json.skins ?? []) countUse(skin.inverseBindMatrices)
  for (const node of json.nodes ?? []) Object.values(node.extensions?.EXT_mesh_gpu_instancing?.attributes ?? {}).forEach(countUse)
  const read = id => uses.get(id) === 1 ? lookup.get(json.accessors[id]) : null
  for (const p of primitives) {
    if ((p.mode ?? 4) !== 4 || p.targets || p.attributes.JOINTS_0 != null || p.extensions) continue
    const pos = read(p.attributes.POSITION)
    if (!pos || pos.a.componentType !== 5126 || pos.size !== 3 || pos.a.count > 3000000) continue
    const attributes = Object.values(p.attributes).map(read)
    if (attributes.some(item => !item || item.a.count !== pos.a.count)) continue
    const index = read(p.indices)
    if (p.indices != null && (!index || index.size !== 1 || ![5121, 5123, 5125].includes(index.a.componentType))) continue
    const count = index?.a.count ?? pos.a.count
    if (count < 96 || count % 3 || count > 6000000) continue
    const indices = index ? new Uint32Array(index.data) : indexCorners(attributes, count)
    if (indices.some(i => i >= pos.a.count)) throw new Error("Invalid mesh indices.")
    const target = Math.max(4, Math.round(count / 3 * ratio)) * 3
    // Welding leaves unused corners in the position array. Ignore them
    // during topology checks so they don't appear to be locked seams.
    const [reduced] = MeshoptSimplifier.simplify(indices, pos.data, 3, target, 0.01, ["LockBorder", "Sparse"])
    if (reduced.length >= count || reduced.length < 12) continue
    const [map, vertices] = MeshoptSimplifier.compactMesh(reduced)
    for (const item of attributes) {
      const { data, size } = item
      const output = new data.constructor(vertices * size)
      for (let i = 0; i < map.length; i++) {
        if (map[i] >= vertices) continue
        for (let j = 0; j < size; j++) output[map[i] * size + j] = data[i * size + j]
      }
      replace(item, output)
    }
    if (index) replace(index, new index.data.constructor(reduced))
    else {
      const small = vertices < 65535
      const data = small ? new Uint16Array(reduced) : reduced
      const bufferView = views.push(new Uint8Array(data.buffer)) - 1
      json.bufferViews.push({ buffer: 0, target: 34963 })
      p.indices = json.accessors.push({ bufferView, componentType: small ? 5123 : 5125,
        count: reduced.length, type: "SCALAR" }) - 1
    }
  }
  for (const [id, list] of streams) {
    if (list.some(item => item.output)) views[id] = repack(list, views[id])
  }
}
