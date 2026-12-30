import { Matrix3, Vector3 } from "three"

// Work in fitted world space, so different parent rotations and scales do
// not change the amount of separation. Keep vertex buffers untouched.
function collectParts(root) {
  root.updateWorldMatrix(true, true)
  const parts = []
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.attributes.position?.count) return
    const source = mesh.isInstancedMesh ? mesh : mesh.geometry
    if (!source.boundingBox) source.computeBoundingBox()
    const box = source.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
    if (box.isEmpty()) return
    parts.push({
      mesh, box, center: box.getCenter(new Vector3()),
      original: mesh.matrix.clone(), autoUpdate: mesh.matrixAutoUpdate,
      offset: new Vector3(),
    })
  })
  return parts
}

// Evenly space the offsets in center order. The original order breaks ties,
// so concentric parts separate predictably too.
function spreadAlong(parts, axis, radius) {
  parts.sort((a, b) => a.center[axis] - b.center[axis])
  parts.forEach(({ offset }, index) => {
    offset[axis] += radius * (2 * index / (parts.length - 1) - 1)
  })
}

function autoSpread(parts, radius) {
  const clusters = new Map()
  for (const part of parts) {
    const { center, offset } = part
    offset.copy(center).multiplyScalar(0.9)
    const distance = center.length()
    if (distance > radius * 0.01) {
      offset.addScaledVector(center, 0.7 * radius / distance)
    }
    const key = center.toArray().map(n => Math.round(100 * n / radius)).join(",")
    if (!clusters.has(key)) clusters.set(key, [])
    clusters.get(key).push(part)
  }
  for (const cluster of clusters.values()) {
    if (cluster.length < 2) continue
    // For concentric parts, prefer the direction that clears their faces
    // with the least travel (for example, the normal of a stack of plates).
    const size = new Vector3()
    const total = new Vector3()
    for (const { box } of cluster) total.add(box.getSize(size))
    const axis = ["x", "y", "z"].reduce((a, b) => total[a] <= total[b] ? a : b)
    spreadAlong(cluster, axis, Math.max(radius, Math.min(total[axis], radius * 3)))
  }
}

export function planExplosion(root, stats, axis = "auto", sampleOffset) {
  if (stats.hasSkin || stats.meshCount < 2) return null
  const parts = collectParts(root)
  if (parts.length < 2) return null

  if (axis !== "auto") spreadAlong(parts, axis, stats.radius * 1.25)
  else if (sampleOffset) {
    for (const part of parts) part.offset.copy(sampleOffset(part.mesh)).multiplyScalar(stats.scale)
  } else autoSpread(parts, stats.radius)

  const offsets = new Map(parts.map(part => [part.mesh, part.offset]))
  let expandedRadius = stats.radius
  const transforms = parts.map(({ mesh, box, offset, original, autoUpdate }) => {
    // The farthest corner of each translated box bounds the exploded model.
    box.translate(offset)
    const far = box.max.clone().max(box.min.clone().negate())
    expandedRadius = Math.max(expandedRadius, far.length())

    // A nested mesh inherits the motion of its closest mesh ancestor.
    let parent = mesh.parent
    while (parent && !offsets.has(parent)) parent = parent.parent
    const relative = offset.clone()
    if (parent) relative.sub(offsets.get(parent))
    if (mesh.parent) relative.applyMatrix3(new Matrix3().setFromMatrix4(mesh.parent.matrixWorld).invert())
    return { mesh, original, autoUpdate, local: relative }
  })

  return {
    apply(fraction) {
      const t = Math.max(0, Math.min(1, fraction))
      for (const { mesh, original, autoUpdate, local } of transforms) {
        mesh.matrixAutoUpdate = t === 0 ? autoUpdate : false
        mesh.matrix.copy(original)
        if (t > 0) {
          const m = mesh.matrix.elements
          m[12] += t * local.x
          m[13] += t * local.y
          m[14] += t * local.z
        }
        mesh.matrixWorldNeedsUpdate = true
      }
      // Fit the separated parts without resetting the user's orbit or zoom.
      return stats.radius / (stats.radius + t * (expandedRadius - stats.radius))
    },
  }
}
