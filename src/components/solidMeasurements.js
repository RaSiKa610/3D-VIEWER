import { Matrix3, Matrix4, Vector3 } from "three"

// UV seams, hard normals and STL triangle soup can duplicate vertex records.
// Assign the same ID to coincident positions, allowing for roundoff at seams.
// Integer tables keep the scan path independent of JS Map/string overhead.
async function weld(mesh, pause) {
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new Vector3())
  const step = Math.max(size.x, size.y, size.z) * 1e-12 || 1e-12
  const count = geometry.attributes.position.count
  const table = new Uint32Array(2 * count + 1)
  const ids = new Uint32Array(count)
  const here = new Vector3(), other = new Vector3()
  function key(i, target) {
    mesh.getVertexPosition(i, target)
    target.sub(geometry.boundingBox.min).divideScalar(step).round()
  }
  for (let i = 0; i < count; i++) {
    if (!(i % 8192) && pause.due()) await pause.wait()
    key(i, here)
    const hash = Math.imul(here.x, 73856093) ^ Math.imul(here.y, 19349663) ^ Math.imul(here.z, 83492791)
    let slot = (hash >>> 0) % table.length
    while (table[slot]) {
      key(table[slot] - 1, other)
      if (here.equals(other)) break
      slot = (slot + 1) % table.length
    }
    if (!table[slot]) table[slot] = i + 1
    ids[i] = table[slot] - 1
  }
  return ids
}

// A closed, consistently oriented surface uses every edge exactly twice,
// in opposite directions. Check that condition before showing a volume.
function edgeCheck(triangles) {
  const capacity = 2 * triangles + 1
  const table = new Uint32Array(capacity * 2)
  let distinct = 0, pending = 0
  return {
    add(a, b) {
      const lo = Math.min(a, b), hi = Math.max(a, b)
      const direction = a < b ? 1 : 2
      let slot = ((Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) >>> 0) % capacity
      while (table[2 * slot]) {
        const encoded = table[2 * slot + 1]
        if (table[2 * slot] === lo + 1 && (encoded >>> 2) === hi) {
          if ((encoded & 3) !== 3 - direction) return false
          table[2 * slot + 1] = encoded | 3
          pending--
          return true
        }
        slot = (slot + 1) % capacity
      }
      if (++distinct * 2 > triangles * 3) return false
      table[2 * slot] = lo + 1
      table[2 * slot + 1] = hi * 4 + direction
      pending++
      return true
    },
    closed: () => pending === 0 && distinct > 0,
  }
}

function authoredMatrix(mesh, root) {
  // Recompose only the source tree, excluding the viewer fit and exploded offsets.
  const result = new Matrix4()
  const local = new Matrix4()
  for (let node = mesh; node; node = node.parent) {
    result.premultiply(local.compose(node.position, node.quaternion, node.scale))
    if (node === root) break
  }
  return result
}

function instances(mesh) {
  return mesh.isInstancedMesh ? mesh.count : 1
}

async function measureMesh(mesh, root, volume, pause) {
  const { index, attributes } = mesh.geometry
  const count = index?.count ?? attributes.position.count
  if (!count || count % 3 !== 0 || !instances(mesh)) return null
  const ids = volume ? await weld(mesh, pause) : null
  const edges = volume ? edgeCheck(count / 3) : null
  const matrix = authoredMatrix(mesh, root)
  const instance = new Matrix4(), linear = new Matrix3()
  const origin = mesh.getVertexPosition(index ? index.getX(0) : 0, new Vector3())
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let total = 0, correction = 0
  // Signed tetrahedra in local coordinates avoid cancellation from large
  // translations. Volume scales by |det|, area needs each transformed triangle.
  for (let copy = 0; copy < (volume ? 1 : instances(mesh)); copy++) {
    if (mesh.isInstancedMesh) mesh.getMatrixAt(copy, instance)
    linear.setFromMatrix4(instance.premultiply(matrix))
    for (let i = 0; i < count; i += 3) {
      if (!(i % 12288) && pause.due()) await pause.wait()
      const ia = index ? index.getX(i) : i
      const ib = index ? index.getX(i + 1) : i + 1
      const ic = index ? index.getX(i + 2) : i + 2
      mesh.getVertexPosition(ia, a)
      mesh.getVertexPosition(ib, b).sub(a)
      mesh.getVertexPosition(ic, c).sub(a)
      let value
      if (volume) {
        const x = ids[ia], y = ids[ib], z = ids[ic]
        if (x === y || y === z || z === x) continue
        if (!edges.add(x, y) || !edges.add(y, z) || !edges.add(z, x)) return null
        value = a.sub(origin).dot(b.cross(c)) / 6
      } else {
        value = b.applyMatrix3(linear).cross(c.applyMatrix3(linear)).length() * 0.5
      }
      const adjusted = value - correction
      const sum = total + adjusted
      correction = (sum - total) - adjusted
      total = sum
    }
  }
  if (volume) {
    if (!edges.closed() || !total) return null
    let factor = 1
    if (mesh.isInstancedMesh) {
      factor = 0
      for (let i = 0; i < mesh.count; i++) {
        if (!(i % 4096) && pause.due()) await pause.wait()
        mesh.getMatrixAt(i, instance)
        factor += Math.abs(instance.determinant())
      }
    }
    total = Math.abs(total * matrix.determinant()) * factor
  }
  return Number.isFinite(total) && total > 0 ? total : null
}

export async function measureSurfaces(model, meshes, mode, signal) {
  let last = performance.now()
  const pause = {
    due: () => performance.now() - last > 12,
    async wait() {
      await new Promise(resolve => setTimeout(resolve, 0))
      signal?.throwIfAborted()
      last = performance.now()
    },
  }
  signal?.throwIfAborted()
  model.object.updateWorldMatrix(true, true)
  let total = 0
  for (const mesh of meshes) {
    const value = await measureMesh(mesh, model.object, mode === "volume", pause)
    if (value === null) return { value: null, invalid: model.labels.get(mesh) }
    total += value
  }
  return { value: meshes.length ? total : null }
}
