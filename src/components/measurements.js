import { MathUtils, Matrix4, Vector3 } from "three"

export const metersPerUnit = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 }

export function previewScale(size, unit) {
  const extent = Math.max(...size)
  const scale = unit === "fit" || unit === "small" ? (unit === "fit" ? 0.5 : 0.2) / extent : metersPerUnit[unit]
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(extent) || extent <= 0) {
    throw new Error("Choose a valid scale for this model.")
  }
  return scale
}

// A hit is already in the viewer's fitted world space. For snapping, examine
// only the hit triangle and use the same transforms as the raycast.
export function pickPoint(hit, snap, plane) {
  const { object, face, instanceId, point } = hit
  if (!snap || !face) return point.clone()

  const instance = new Matrix4()
  if (object.isInstancedMesh) object.getMatrixAt(instanceId, instance)
  let nearest
  let best = Infinity
  for (const index of [face.a, face.b, face.c]) {
    const vertex = object.getVertexPosition(index, new Vector3())
    vertex.applyMatrix4(instance).applyMatrix4(object.matrixWorld)
    if (plane && plane.distanceToPoint(vertex) < 0) continue
    const distance = vertex.distanceToSquared(point)
    if (distance < best) {
      nearest = vertex
      best = distance
    }
  }
  return nearest ?? point.clone()
}

export function addPoint(measure, point) {
  const { mode, points } = measure
  const complete = points.length === (mode === "distance" ? 2 : 3)
  if (!complete && points.at(-1)?.distanceToSquared(point) <= 1e-20) {
    return { ...measure, repeated: true }
  }
  return { mode, points: complete ? [point] : [...points, point] }
}

export function formatLength(length, { source, display }) {
  const value = source ? length * metersPerUnit[source] / metersPerUnit[display] : length
  return Number(value.toPrecision(5)).toString()
}

export function measurementLabel({ mode, points }, fitScale, units) {
  const [a, b, c] = points
  if (mode === "distance" && b) {
    // Undo only the uniform fit. Authored transforms, including node scale, count.
    const distance = a.distanceTo(b) / fitScale
    return formatLength(distance, units) + " " + (units.display || "units")
  }
  if (mode === "angle" && c) {
    const ba = a.clone().sub(b)
    const bc = c.clone().sub(b)
    return MathUtils.radToDeg(ba.angleTo(bc)).toFixed(1) + "°"
  }
  return ""
}
