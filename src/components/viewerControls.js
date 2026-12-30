import { Color, MathUtils, Sphere, Vector3 } from "three"

const accent = new Color(0x536dff)

export function meshDetails(mesh) {
  const { geometry } = mesh
  const vertices = geometry.attributes.position?.count ?? 0
  const triangles = Math.floor((geometry.index?.count ?? vertices) / 3)
  return { vertices, triangles }
}

// A single material can belong to several meshes, or several slots on one mesh.
// Keep the original references and textures intact, including any emissive color.
export function highlightMesh(mesh) {
  const original = mesh.material
  const copies = new Map()
  function tint(material) {
    if (!material) return material
    if (copies.has(material)) return copies.get(material)
    const copy = material.clone()
    // Three clones planes too. The highlight must track the live cut.
    copy.clippingPlanes = material.clippingPlanes
    if (copy.emissive) {
      copy.emissive.copy(accent)
      copy.emissiveIntensity = 0.85
      copy.emissiveMap = null
    } else {
      copy.color?.lerp(accent, 0.8)
    }
    copies.set(material, copy)
    return copy
  }
  const highlighted = Array.isArray(original) ? original.map(tint) : tint(original)
  mesh.material = highlighted
  return () => {
    if (mesh.material === highlighted) mesh.material = original
    for (const copy of copies.values()) copy.dispose()
  }
}

export function isMeshClick(event) {
  return event.object.isMesh && event.button === 0 && event.delta <= 2
}

// Both the camera and the raycaster respect layers. Masking the mesh alone
// leaves nested child parts selectable, even when their parent is hidden.
export function applyPartVisibility(root, { hidden, isolated }) {
  if (!hidden.length && !isolated) return
  const masks = new Map()
  function hide(node) {
    masks.set(node, node.layers.mask)
    node.layers.disableAll()
  }
  if (isolated) {
    root.traverse(node => {
      if (node !== isolated.mesh && (node.isMesh || node.isLine || node.isPoints)) hide(node)
    })
  } else {
    for (const { mesh } of hidden) hide(mesh)
  }
  return () => {
    for (const [node, mask] of masks) node.layers.mask = mask
  }
}

export function setPlayback(action, playing) {
  // stop() resets the clip to its first frame.
  action.paused = !playing
}

// OrbitControls retains a portion of the previous drag between frames. Drain
// that movement without changing the view before stopping or reframing.
export function stopOrbit(controls) {
  const position = controls.object.position.clone()
  const target = controls.target.clone()
  const damping = controls.enableDamping
  controls.autoRotate = false
  controls.enableDamping = false
  controls.update()
  controls.object.position.copy(position)
  controls.target.copy(target)
  controls.enableDamping = damping
  controls.update()
}

export function resetView(controls, radius) {
  stopOrbit(controls)
  controls.position0.setLength(fitDistance(controls.object, radius))
  controls.reset()
}

export function fitDistance(camera, radius) {
  const vertical = MathUtils.degToRad(camera.getEffectiveFOV() / 2)
  const horizontal = Math.atan(Math.tan(vertical) * camera.aspect)
  return radius * 1.12 / Math.sin(Math.min(vertical, horizontal))
}

export function focusMesh(controls, mesh) {
  // A selected mesh may parent other, much larger parts. Only frame its
  // own geometry, including its instances or current skinned pose.
  mesh.updateWorldMatrix(true, false)
  const source = mesh.boundingBox !== undefined ? mesh : mesh.geometry
  if (!source.boundingBox || mesh.isSkinnedMesh) source.computeBoundingBox()
  const bounds = source.boundingBox.clone().applyMatrix4(mesh.matrixWorld).getBoundingSphere(new Sphere())
  if (!Number.isFinite(bounds.radius) || bounds.radius <= 0) return
  stopOrbit(controls)
  const camera = controls.object
  const direction = new Vector3().subVectors(camera.position, controls.target).normalize()
  const distance = camera.isOrthographicCamera ? 4
    : Math.max(fitDistance(camera, bounds.radius), bounds.radius + camera.near * 2)
  if (camera.isOrthographicCamera) {
    camera.zoom = MathUtils.clamp(1 / (bounds.radius * 1.12), controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
  }
  controls.target.copy(bounds.center)
  camera.position.copy(bounds.center).addScaledVector(direction, distance)
  controls.update()
}
