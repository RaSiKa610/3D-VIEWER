const glbType = "model/gltf-binary"
const magic = 0x46546c67
const jsonTag = 0x4e4f534a
const binTag = 0x004e4942
const pad = n => (4 - n % 4) % 4

function pack(json, chunks) {
  const bytes = new TextEncoder().encode(JSON.stringify(json))
  const spaces = new Uint8Array(pad(bytes.length)).fill(32)
  const size = 20 + bytes.length + spaces.length + chunks.size
  const header = new DataView(new ArrayBuffer(20))
  for (const [i, value] of [magic, 2, size, bytes.length + spaces.length, jsonTag].entries()) {
    header.setUint32(i * 4, value, true)
  }
  return new Blob([header, bytes, spaces, chunks], { type: glbType })
}

export { glbType, magic, jsonTag, binTag, pad, pack }
