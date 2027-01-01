import * as THREE from "three"
import { ceilingColors, roofColors } from "./roofSettings.js"

const epsilon = 1e-7
const rectangle = (l, t, r, b) => [
  new THREE.Vector2(l, t), new THREE.Vector2(r, t), new THREE.Vector2(r, b), new THREE.Vector2(l, b),
]
const key = p => Math.round(p.x * 1e6) + "," + Math.round(p.y * 1e6)

// Reuse the room graph. Cancelling shared edges keeps fascia and gable
// infill off internal partitions, including split edges at T-junctions.
function coverFootprint(rooms, unit) {
  const triangles = [], edges = new Map()
  const bounds = new THREE.Box2()
  let area = 0
  function add(rings) {
    const indices = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
    const points = rings.flat()
    for (const face of indices) triangles.push(face.map(i => points[i]))
    for (const ring of rings) {
      let a = ring.at(-1)
      for (const b of ring) {
        bounds.expandByPoint(b)
        const u = key(a), v = key(b), id = u < v ? u + ":" + v : v + ":" + u
        if (!edges.delete(id)) edges.set(id, [a, b])
        a = b
      }
    }
  }
  for (const room of rooms) {
    area += room.area * unit * unit
    add(room.rings.map(ring => ring.map(p => new THREE.Vector2(p.x * unit, p.y * unit))))
  }
  if (!triangles.length || !edges.size) return null
  const { min, max } = bounds
  const width = max.x - min.x, depth = max.y - min.y
  if (width < epsilon || depth < epsilon) return null
  return { triangles, edges: [...edges.values()], min, max,
    rectangular: Math.abs(width * depth - area) < 1e-5, estimated: false }
}

// A scan with disconnected walls may not have a single enclosed face.
// Offer a clearly labelled bounding rectangle for a rough preview.
export function floorCover(walls, result, plan) {
  if (walls.length < 3) return null
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  const detected = coverFootprint(result?.rooms ?? [], unit)
  if (detected) return detected
  const box = new THREE.Box2()
  for (const wall of walls) for (const end of [1, 2]) {
    box.expandByPoint(new THREE.Vector2(wall["x" + end] * plan.imageWidth, wall["y" + end] * plan.imageHeight))
  }
  const { min, max } = box
  const area = (max.x - min.x) * (max.y - min.y)
  if (area < 1) return null
  const rings = [rectangle(min.x, min.y, max.x, max.y)]
  const estimated = coverFootprint([{ rings, area }], unit)
  return estimated && { ...estimated, estimated: true }
}

// Clip a convex polygon against a half-plane. Splitting triangles instead
// of just lifting their corners preserves the ridge and real stair holes.
function clip(points, side) {
  const out = []
  let a = points.at(-1)
  if (!a) return out
  let d = side(a)
  for (const b of points) {
    const e = side(b)
    if ((d < 0) !== (e < 0)) out.push(a.clone().lerp(b, d / (d - e)))
    if (e >= 0) out.push(b)
    a = b
    d = e
  }
  return out
}

function fan(poly, emit) {
  for (let i = 2; i < poly.length; i++) {
    const a = poly[0], b = poly[i - 1], c = poly[i]
    if (Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) > epsilon) emit(a, b, c)
  }
}

function mesh(name, positions, material, uv, colors) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  if (uv) geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  if (colors) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const item = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...material }))
  item.name = name
  item.receiveShadow = true
  item.castShadow = true
  return item
}

export function createCeiling(footprint, rise, finish, up) {
  if (!footprint || finish === "off") return null
  const positions = []
  const outside = up && [
    p => up.x - up.halfX - p.x, p => p.x - up.x - up.halfX,
    p => up.z - up.halfZ - p.y, p => p.y - up.z - up.halfZ,
  ]
  const emit = (a, b, c) => {
    for (const p of [a, b, c]) positions.push(p.x, rise - 0.16, p.y)
  }
  for (const triangle of footprint.triangles) {
    if (!up) fan(triangle, emit)
    else {
      let rest = triangle
      for (const side of outside) {
        fan(clip(rest, side), emit)
        rest = clip(rest, p => -side(p))
        if (!rest.length) break
      }
    }
  }
  return positions.length ? mesh("Ceiling", positions, { color: ceilingColors[finish], roughness: 0.94 }) : null
}

function seamTexture() {
  // A repeating one-dimensional strip gives the metal seams a highlight
  // and a recessed edge, with no image requests or extra draw calls.
  const bytes = new Uint8Array(64 * 4).fill(255)
  for (const [i, value] of [116, 165, 255, 255, 215, 233].entries()) bytes.fill(value, i * 4, i * 4 + 3)
  const map = new THREE.DataTexture(bytes, 64, 1)
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function createRoof(footprint, rise, settings, walls) {
  if (!footprint || settings.style === "none") return null
  const { min, max, rectangular } = footprint
  const { style, pitch, rotate, finish } = settings
  const size = Math.min(max.x - min.x, max.y - min.y)
  const rim = Math.min(2.5, size * 0.025)
  const overhang = rectangular ? Math.min(size * 0.09, 3 + Math.max(...walls.map(w => w.thickness * 250))) : 0
  const l = min.x - overhang, r = max.x + overhang, t = min.y - overhang, b = max.y + overhang
  const sheet = rectangle(l, t, r, b)
  const faces = rectangular ? [sheet] : footprint.triangles
  const border = rectangular ? sheet.map((p, i) => [p, sheet[(i + 1) % 4]]) : footprint.edges
  const slope = Math.tan(pitch * Math.PI / 180)
  const acrossX = (r - l < b - t) !== rotate
  const xPlanes = [p => p.x - l, p => r - p.x], zPlanes = [p => p.y - t, p => b - p.y]
  const planes = style === "flat" ? [() => 0] : style === "hip" ? [...xPlanes, ...zPlanes] : acrossX ? xPlanes : zPlanes
  const positions = [], uv = [], colors = []
  const paint = new THREE.Color(roofColors[finish]), trim = paint.clone().multiplyScalar(0.46)
  const siding = new THREE.Color("#dbd1c1")
  let height = 0
  function vertex(p, y, color, u = 0.5) {
    positions.push(p.x, y, p.y)
    uv.push(u, 0.5)
    colors.push(color.r, color.g, color.b)
    height = Math.max(height, y - rise)
  }
  for (const plane of planes) {
    const y = p => rise + rim + plane(p) * slope
    const seam = p => (xPlanes.includes(plane) ? p.y : p.x) / 12
    const cuts = planes.filter(other => other !== plane).map(other => p => other(p) - plane(p))
    for (const face of faces) {
      const patch = cuts.reduce(clip, face)
      fan(patch, (a, b, c) => {
        for (const p of [a, c, b]) vertex(p, y(p), paint, seam(p))
      })
    }
    // Each perimeter segment may cross a ridge. Split it at the same
    // planes as the sheets so gable ends meet the slopes precisely.
    function skirt(edges, color, top, base) {
      for (const [start, end] of edges) {
        let a = start, b = end
        for (const side of cuts) {
          const x = side(a), z = side(b)
          if (x < 0 && z < 0) { a = b; break }
          if (x < 0 || z < 0) {
            const split = a.clone().lerp(b, x / (x - z))
            if (x < 0) a = split
            else b = split
          }
        }
        if (a.distanceToSquared(b) < epsilon) continue
        vertex(a, base(a), color); vertex(b, top(b), color); vertex(a, top(a), color)
        vertex(a, base(a), color); vertex(b, base(b), color); vertex(b, top(b), color)
      }
    }
    skirt(border, trim, y, p => y(p) - rim)
    if (style !== "flat") skirt(footprint.edges, siding, p => y(p) - (rectangular ? 0 : rim), () => rise)
  }
  const roof = mesh("Roof", positions, { vertexColors: true, map: seamTexture(), roughness: 0.68 }, uv, colors)
  roof.userData.height = height
  return roof
}

export function disposeCover(item) {
  if (!item) return
  item.removeFromParent()
  item.geometry.dispose()
  item.material.map?.dispose()
  item.material.dispose()
}
