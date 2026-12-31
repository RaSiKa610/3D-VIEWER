import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, LoadingManager, Mesh,
  MeshStandardMaterial, Points, PointsMaterial, Texture, TextureLoader,
} from "three"
import { modelName } from "./modelFormats.js"
import { disposeUpload } from "./modelUpload.js"

function meshFor(geometry, name) {
  const { position, normal, color } = geometry.attributes
  if (!position?.count || (geometry.index?.count ?? position.count) % 3) throw new Error("Invalid mesh")
  if (!normal || normal.count !== position.count || !normal.array.some(Boolean)) geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, new MeshStandardMaterial({
    side: DoubleSide, roughness: 0.72, vertexColors: !!color,
  }))
  mesh.name = name
  return mesh
}

async function readSTL(bytes, name) {
  const header = new TextDecoder().decode(bytes.slice(0, 80))
  const binary = bytes.byteLength >= 84 && new DataView(bytes).getUint32(80, true) * 50 + 84 === bytes.byteLength
  if (!binary && !/^\s*solid\b/.test(header)) throw new Error("Invalid STL header")
  const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js")
  const geometry = new STLLoader().parse(bytes)
  const names = geometry.userData.groupNames
  if (geometry.groups.length < 2) {
    geometry.clearGroups()
    return meshFor(geometry, names?.[0]?.trim() || name)
  }

  // ASCII STL can contain several named solids. Each part shares the file's
  // backing arrays, while getting its own bounds and selectable material.
  const root = new Group()
  for (const { start, count, materialIndex } of geometry.groups) {
    if (!count) continue
    const part = new BufferGeometry()
    for (const [key, attribute] of Object.entries(geometry.attributes)) {
      const { array, itemSize, normalized } = attribute
      part.setAttribute(key, new BufferAttribute(array.subarray(start * itemSize, (start + count) * itemSize), itemSize, normalized))
    }
    root.add(meshFor(part, names[materialIndex]?.trim() || "Solid " + (materialIndex + 1)))
  }
  return root
}

async function readPLY(bytes, name) {
  const prefix = new TextDecoder().decode(bytes.slice(0, 65536))
  const end = prefix.search(/[\r\n]+end_header[\r\n]/)
  if (end < 0) throw new Error("Missing PLY header")
  const header = prefix.slice(0, end)
  const vertexCount = Number(/^element\s+vertex\s+(\d+)/m.exec(header)?.[1])
  const faces = Number(/^element\s+face\s+(\d+)/m.exec(header)?.[1] ?? 0)
  if (!/^ply[\r\n]/.test(header) || !vertexCount || vertexCount > bytes.byteLength / 3 || faces > bytes.byteLength) {
    throw new Error("Invalid PLY header")
  }
  const { PLYLoader } = await import("three/examples/jsm/loaders/PLYLoader.js")
  const geometry = new PLYLoader().parse(bytes)
  const { position, color } = geometry.attributes
  if (!position?.count || (color && color.count !== position.count)) throw new Error("Incomplete PLY")
  if (faces) {
    // The loader expands face-specific colors and texture coordinates to
    // non-indexed triangles. Plain vertex colors alone do not imply faces.
    const faceProperties = header.split(/^element\s+face\s+\d+/m)[1].split(/^element\s+/m)[0]
    const expanded = /\b(texcoord|red)\b/.test(faceProperties)
    if ((geometry.index?.count ?? position.count) < faces * 3 ||
        (!geometry.index && !expanded) ||
        geometry.index?.array.some(i => i >= position.count)) throw new Error("Invalid PLY faces")
    return meshFor(geometry, name)
  }
  if (position.count !== vertexCount) throw new Error("Incomplete point cloud")
  const points = new Points(geometry, new PointsMaterial({
    size: 2.5, sizeAttenuation: false, vertexColors: !!color,
  }))
  points.name = name
  // Point clouds have no faces to select. Avoid raycasting millions of points.
  points.raycast = () => {}
  return points
}

// FBX supports external filenames. Only decode local embedded images and
// wait for them before rendering, including in demand-rendered comparisons.
export class EmbeddedTextures extends TextureLoader {
  pending = []
  load(url) {
    if (!/^(blob:|data:image\/(png|jpe?g|webp|bmp|tiff|tga);base64,)/i.test(url)) return new Texture()
    let texture
    this.pending.push(new Promise(resolve => {
      texture = super.load(url, resolve, undefined, () => resolve(null))
    }).finally(() => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url)
    }))
    return texture
  }
}

async function readFBX(bytes) {
  const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js")
  const manager = new LoadingManager()
  const textures = new EmbeddedTextures(manager)
  manager.addHandler(/.*/, textures)
  const scene = new FBXLoader(manager).parse(bytes, "")
  await Promise.all(textures.pending)
  scene.traverse(node => {
    if (!node.isMesh) return
    if (!node.geometry.attributes.normal) node.geometry.computeVertexNormals()
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of materials) {
      for (const [key, value] of Object.entries(material)) {
        if (value?.isTexture && !value.image) material[key] = null
      }
    }
  })
  return scene
}

export async function readAdditionalModel(upload, signal) {
  const readers = { stl: readSTL, ply: readPLY, fbx: readFBX }
  const bytes = await upload.source.arrayBuffer()
  if (signal?.aborted) return null
  const root = await readers[upload.format](bytes, modelName(upload.name))
  if (signal?.aborted) {
    disposeUpload(root)
    return null
  }
  return root
}
