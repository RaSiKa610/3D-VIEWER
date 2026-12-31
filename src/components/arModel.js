import { Box3, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, Vector3 } from "three"
import { snapshotMaterials } from "./materials.js"
import { previewScale } from "./measurements.js"

// Share immutable attributes, with a separate geometry wrapper for the XR renderer.
// For a deformed mesh, freeze the displayed pose without changing the animation.
function geometryFor(mesh) {
  const geometry = new BufferGeometry()
  const source = mesh.geometry
  geometry.attributes = { ...source.attributes }
  geometry.deleteAttribute("skinIndex")
  geometry.deleteAttribute("skinWeight")
  geometry.index = source.index
  geometry.groups = source.groups.slice()
  if (mesh.isSkinnedMesh || mesh.morphTargetInfluences?.some(Boolean)) {
    const count = source.attributes.position.count
    const positions = new BufferAttribute(new Float32Array(count * 3), 3)
    const v = new Vector3()
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, v)
      positions.setXYZ(i, v.x, v.y, v.z)
    }
    geometry.setAttribute("position", positions)
    geometry.deleteAttribute("normal")
    geometry.computeVertexNormals()
  }
  return geometry
}

export function assembledMeshes(model, edits, maxParts = Infinity) {
  const materialFor = snapshotMaterials(model, edits)
  const content = new Group()
  const instance = new Matrix4()
  // Recompose local transforms to leave out the viewer fit and exploded offsets.
  function visit(node, parent) {
    const matrix = new Matrix4().compose(node.position, node.quaternion, node.scale).premultiply(parent)
    if (model.slots.has(node)) {
      const geometry = geometryFor(node)
      const material = materialFor(node)
      const count = node.isInstancedMesh ? node.count : 1
      if (content.children.length + count > maxParts) throw new Error("Try a model with fewer parts for AR.")
      for (let i = 0; i < count; i++) {
        const mesh = new Mesh(geometry, material)
        mesh.name = node.name
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(matrix)
        if (node.isInstancedMesh) {
          node.getMatrixAt(i, instance)
          mesh.matrix.multiply(instance)
          if (node.instanceColor && !Array.isArray(material)) {
            mesh.material = material.clone()
            mesh.material.color.multiply(new Color().fromBufferAttribute(node.instanceColor, i))
          }
        }
        content.add(mesh)
      }
    }
    for (const child of node.children) visit(child, matrix)
  }
  visit(model.object, new Matrix4())
  return content
}

export function arModel(model, edits, unit) {
  const content = assembledMeshes(model, edits, 10000)
  const box = new Box3().setFromObject(content, true)
  const scale = previewScale(box.getSize(new Vector3()).toArray(), unit)
  box.getCenter(content.position).negate()
  content.position.y = -box.min.y
  const root = new Group()
  root.scale.setScalar(scale)
  root.add(content)
  root.updateMatrixWorld(true)
  return root
}

// USDZExporter accepts a single material per mesh. Split grouped OBJ faces
// into compact geometries so it cannot silently skip a whole part.
function groupGeometry(geometry, { start, count }) {
  const result = new BufferGeometry()
  for (const key of ["position", "normal", "uv", "color"]) {
    const attr = geometry.getAttribute(key)
    if (!attr) continue
    const values = new Float32Array(count * attr.itemSize)
    for (let i = 0; i < count; i++) {
      const vertex = geometry.index ? geometry.index.getX(start + i) : start + i
      for (let j = 0; j < attr.itemSize; j++) values[i * attr.itemSize + j] = attr.getComponent(vertex, j)
    }
    result.setAttribute(key, new BufferAttribute(values, attr.itemSize))
  }
  return result
}

export async function quickLookFile(model, edits, unit) {
  // USDZ serializes geometry as text in memory. Avoid freezing a phone on dense scans.
  if (model.stats.triangleCount > 300000 || model.stats.vertexCount > 900000) {
    throw new Error("For USDZ, simplify the model to 300,000 triangles and 900,000 vertices or fewer.")
  }
  const { USDZExporter } = await import("three/examples/jsm/exporters/USDZExporter.js")
  const root = arModel(model, edits, unit)
  const content = root.children[0]
  for (const mesh of [...content.children]) {
    if (!Array.isArray(mesh.material)) continue
    for (const group of mesh.geometry.groups) {
      const material = mesh.material[group.materialIndex]
      if (!material || !group.count) continue
      const part = new Mesh(groupGeometry(mesh.geometry, group), material)
      part.matrixAutoUpdate = false
      part.matrix.copy(mesh.matrix)
      content.add(part)
    }
    content.remove(mesh)
  }
  if (!content.children.length) throw new Error("No supported meshes for USDZ.")
  const scene = new Group().add(root)
  scene.updateMatrixWorld(true)
  const bytes = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true })
  return new Blob([bytes], { type: "model/vnd.usdz+zip" })
}
