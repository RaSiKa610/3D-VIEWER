import { Box3, Vector3 } from "three"
import { meshDetails } from "./viewerControls.js"
import { glbLimitMiB, modelFormat } from "./modelFormats.js"

export { glbLimitMiB }

// Object URLs are opaque. Keep the original format alongside the URL.
export function createUpload(file) {
  const format = modelFormat(file.name)
  if (!format) throw new Error("Choose a GLB, OBJ, STL, PLY or FBX file. Export .gltf as a single .glb first.")
  if (!file.size) throw new Error("The selected file is empty.")
  const limit = format === "obj" ? 256 : glbLimitMiB
  if (file.size > limit * 1024 * 1024) {
    const size = (file.size / 1024 / 1024).toFixed(1)
    throw new Error(`${file.name} is ${size} MiB. The ${format.toUpperCase()} limit is ${limit} MiB.`)
  }
  if (format === "obj" && file.size > 30 * 1024 * 1024) {
    return { name: file.name, format, file }
  }
  const upload = { name: file.name, format, source: file }
  if (format === "obj" || format === "glb") upload.url = URL.createObjectURL(file)
  return upload
}

export function measureModel(object) {
  let meshCount = 0
  let hasSkin = false
  let vertexCount = 0
  let triangleCount = 0
  const labels = new Map()
  object.traverse(child => {
    if (!child.isMesh || !child.geometry.attributes.position?.count) return
    meshCount++
    if (child.isSkinnedMesh) hasSkin = true
    const { vertices, triangles } = meshDetails(child)
    vertexCount += vertices
    triangleCount += triangles
    labels.set(child, child.name.trim() || `Mesh ${meshCount}`)
  })
  if (object.isPoints) vertexCount = object.geometry.attributes.position.count
  if (!vertexCount) throw new Error("No mesh geometry found.")

  const bounds = new Box3().setFromObject(object)
  const size = bounds.getSize(new Vector3())
  const extent = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(extent) || extent <= 0) throw new Error("Invalid model dimensions.")

  // Apply the fit to a parent group. The uploaded object's transforms stay intact.
  const scale = 2 / extent
  const position = bounds.getCenter(new Vector3()).multiplyScalar(-scale).toArray()
  const radius = size.length() * scale / 2
  const stats = { meshCount, vertexCount, triangleCount, radius, scale, size: size.toArray(), hasSkin }
  return { position, scale, labels, stats }
}

export function viewerModel(object, parser) {
  const info = measureModel(object)
  // Capture the original slots before clipping, wireframe, selection
  // highlighting and material editing change what is attached to the meshes.
  const slots = new Map()
  for (const mesh of info.labels.keys()) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    slots.set(mesh, materials.map(material => ({ material, side: material.side })))
  }
  return { ...info, object, parser, slots }
}

export function setWireframe(object, enabled) {
  object.traverse(child => {
    if (!child.isMesh) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (material) material.wireframe = enabled
    }
  })
}

// Loader primitives belong to one object URL. Release their GPU resources
// when a comparison ends, even though the main renderer stays mounted.
export function disposeUpload(root) {
  const resources = new Set()
  root.traverse(node => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    if (node.isInstancedMesh) resources.add(node)
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of materials) {
      if (!material || resources.has(material)) continue
      resources.add(material)
      for (const value of Object.values(material)) {
        if (value?.isTexture) resources.add(value)
      }
    }
  })
  for (const resource of resources) resource.dispose()
}
