import { BufferAttribute, BufferGeometry } from "three"

// Large scans contain millions of shared vertices. Keep a single position per
// OBJ vertex, and use indices instead of expanding three vertices per triangle.
export async function readLargeObj(file, onProgress = () => {}, signal) {
  const chunkSize = 1024 * 1024
  const decoder = new TextDecoder()
  let positions = new Float32Array(65536)
  let indices = new Uint32Array(65536)
  let p = 0
  let i = 0
  let lineNumber = 0
  let pending = ""

  function appendFaceIndex(value) {
    if (i === indices.length) {
      const next = new Uint32Array(i * 2)
      next.set(indices)
      indices = next
    }
    indices[i++] = value
  }

  function parseLine(line) {
    lineNumber++
    line = line.trimStart()
    if (!/^[vf]\s/.test(line)) return
    const parts = line.split("#", 1)[0].trim().split(/\s+/)
    if (parts[0] === "v") {
      if (p + 3 > positions.length) {
        const next = new Float32Array(positions.length * 2)
        next.set(positions)
        positions = next
      }
      for (let j = 1; j <= 3; j++) {
        const coord = Math.fround(Number(parts[j]))
        if (!Number.isFinite(coord)) throw new Error(`Invalid vertex at line ${lineNumber}.`)
        positions[p++] = coord
      }
      return
    }

    if (parts.length < 4) throw new Error(`Incomplete face at line ${lineNumber}.`)
    // Texture and normal indices are separate in OBJ. For this geometry-only
    // path, use just the first field of v/vt/vn and generate smooth normals.
    let first, previous
    for (let j = 1; j < parts.length; j++) {
      const token = parts[j]
      const slash = token.indexOf("/")
      const n = Number(slash < 0 ? token : token.slice(0, slash))
      const index = n < 0 ? p / 3 + n : n - 1
      if (!Number.isInteger(index) || index < 0 || index >= p / 3) {
        throw new Error(`Invalid vertex reference at line ${lineNumber}.`)
      }
      if (j === 1) first = index
      if (j >= 3) {
        appendFaceIndex(first)
        appendFaceIndex(previous)
        appendFaceIndex(index)
      }
      previous = index
    }
  }

  for (let offset = 0; offset < file.size; offset += chunkSize) {
    signal?.throwIfAborted()
    const bytes = await file.slice(offset, offset + chunkSize).arrayBuffer()
    signal?.throwIfAborted()
    const text = pending + decoder.decode(bytes, { stream: true })
    const lines = text.split(/\r?\n|\r/)
    pending = lines.pop()
    for (const line of lines) parseLine(line)
    onProgress(Math.min(95, Math.floor(95 * (offset + bytes.byteLength) / file.size)))
  }
  parseLine(pending + decoder.decode())
  if (!p || !i) throw new Error("No mesh faces found in this OBJ.")
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(positions.subarray(0, p), 3))
  geometry.setIndex(new BufferAttribute(indices.subarray(0, i), 1))
  geometry.computeVertexNormals()
  return {
    positions: geometry.attributes.position.array,
    normals: geometry.attributes.normal.array,
    indices: geometry.index.array,
  }
}
