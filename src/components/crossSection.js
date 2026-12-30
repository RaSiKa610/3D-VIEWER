import { DoubleSide } from "three"

export const sectionAxes = ["x", "y", "z"]

export function startSection({ size }) {
  // Cut toward the starting camera. A flat drawing needs an in-plane axis.
  const axis = size[2] > 0 ? "z" : size[0] >= size[1] ? "x" : "y"
  return { axis, position: 50, flipped: false }
}

// FittedModel centers its bounds at the world origin. Three.js keeps the
// positive half-space. Flipping swaps sides without moving the cut.
export function updateSection(plane, { size, scale }, { axis, position, flipped }) {
  const extent = size[sectionAxes.indexOf(axis)] * scale
  const boundary = (position / 100 - 0.5) * extent
  const direction = flipped ? 1 : -1
  plane.normal.set(0, 0, 0)
  plane.normal[axis] = direction
  plane.constant = -direction * boundary
  // Keep coplanar faces stable at the two limits despite GPU rounding.
  if (position === 0 || position === 100) {
    plane.constant += Math.sign(plane.constant) * 1e-6
  }
}

// Fiber keeps just the nearest hit per mesh. Drop clipped hits before that
// step so an exposed inner face of the same mesh can still be picked.
function visibleRaycast(raycast, plane) {
  return function (ray, hits) {
    let next = hits.length
    const result = raycast.call(this, ray, hits)
    for (let i = next; i < hits.length; i++) {
      if (plane.distanceToPoint(hits[i].point) >= 0) hits[next++] = hits[i]
    }
    hits.length = next
    return result
  }
}

// Attach once per session. Dragging the slider only changes the shared plane.
// Keep clipping local to the model so measurement labels remain intact.
export function attachSection(root, renderer, plane) {
  const previous = renderer.localClippingEnabled
  renderer.localClippingEnabled = true
  const materials = new Map()
  const raycasts = new Map()
  const planes = [plane]
  root.traverse(node => {
    if (!node.isMesh && !node.isLine && !node.isPoints) return
    raycasts.set(node, Object.hasOwn(node, "raycast") ? node.raycast : null)
    node.raycast = visibleRaycast(node.raycast, plane)
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!material || materials.has(material)) continue
      const { side, clippingPlanes, polygonOffset, polygonOffsetUnits } = material
      materials.set(material, { side, clippingPlanes, polygonOffset, polygonOffsetUnits })
      material.clippingPlanes = planes
      material.side = DoubleSide
      // Revealing back faces can expose coincident surfaces between parts.
      // Give different finishes a small, bounded depth bias to break ties.
      if (node.isMesh && !polygonOffset) {
        material.polygonOffset = true
        material.polygonOffsetUnits = ((materials.size - 1) % 8) * 2
      }
      material.needsUpdate = true
    }
  })

  return () => {
    renderer.localClippingEnabled = previous
    for (const [material, original] of materials) {
      Object.assign(material, original)
      material.needsUpdate = true
    }
    for (const [node, raycast] of raycasts) {
      if (raycast) node.raycast = raycast
      else delete node.raycast
    }
  }
}
