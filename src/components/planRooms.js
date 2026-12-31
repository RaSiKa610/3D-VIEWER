// Split wall centerlines at crossings and T-junctions before following faces.
// Openings belong to a wall, so they don't break a room boundary.
const epsilon = 1e-6
const cross = (x, y, u, v) => x * v - y * u

function intersections(a, b) {
  const x = b.x - a.x, y = b.y - a.y
  const det = cross(a.dx, a.dy, b.dx, b.dy)
  if (Math.abs(det) > 1e-12 * a.length * b.length) {
    const t = cross(x, y, b.dx, b.dy) / det
    const u = cross(x, y, a.dx, a.dy) / det
    if (t < -1e-10 || t > 1 + 1e-10 || u < -1e-10 || u > 1 + 1e-10) return
    if (t > 0 && t < 1) a.cuts.add(t)
    if (u > 0 && u < 1) b.cuts.add(u)
  } else if (Math.abs(cross(x, y, a.dx, a.dy)) < epsilon * a.length) {
    // Overlapping or reversed walls must only contribute each edge once.
    for (const [line, other] of [[a, b], [b, a]]) {
      for (const end of [0, 1]) {
        const t = ((other.x + end * other.dx - line.x) * line.dx +
          (other.y + end * other.dy - line.y) * line.dy) / line.length ** 2
        if (t > 0 && t < 1) line.cuts.add(t)
      }
    }
  }
}

function graph(walls, { imageWidth: w, imageHeight: h }) {
  const lines = walls.map(wall => {
    const dx = (wall.x2 - wall.x1) * w, dy = (wall.y2 - wall.y1) * h
    return { x: wall.x1 * w, y: wall.y1 * h, dx, dy, length: Math.hypot(dx, dy), cuts: new Set([0, 1]) }
  }).filter(line => line.length > epsilon)
  let cuts = 0
  for (const [i, a] of lines.entries()) {
    for (let j = 0; j < i; j++) {
      const b = lines[j]
      const before = a.cuts.size + b.cuts.size
      intersections(a, b)
      cuts += a.cuts.size + b.cuts.size - before
      // Bound memory on unusually dense linework.
      if (cuts > 12000) return null
    }
  }
  const nodes = new Map()
  for (const line of lines) {
    let previous
    for (const t of [...line.cuts].sort((a, b) => a - b)) {
      const x = line.x + t * line.dx, y = line.y + t * line.dy
      const key = Math.round(x / epsilon) + "," + Math.round(y / epsilon)
      if (!nodes.has(key)) nodes.set(key, { x, y, edges: new Set(), visited: new Set() })
      const current = nodes.get(key)
      if (previous && previous !== current) {
        previous.edges.add(current)
        current.edges.add(previous)
      }
      previous = current
    }
  }
  for (const node of nodes.values()) {
    const angle = p => Math.atan2(p.y - node.y, p.x - node.x)
    node.edges = [...node.edges].sort((a, b) => angle(a) - angle(b))
  }
  return nodes
}

function trace(start, neighbor) {
  const ring = []
  let a = start, b = neighbor, twiceArea = 0
  do {
    a.visited.add(b)
    ring.push({ x: a.x, y: a.y })
    twiceArea += cross(a.x, a.y, b.x, b.y)
    const next = b.edges.at(b.edges.indexOf(a) - 1)
    a = b
    b = next
  } while (a !== start || b !== neighbor)
  return { ring, area: twiceArea / 2 }
}

// Odd-even spans also work for concave rooms and enclosed courtyards.
function spans(rings, y) {
  const xs = []
  for (const ring of rings) {
    let a = ring.at(-1)
    for (const b of ring) {
      if ((a.y > y) !== (b.y > y)) xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y))
      a = b
    }
  }
  return xs.sort((a, b) => a - b)
}

function labelPoint(rings) {
  const ys = rings[0].map(p => p.y)
  const min = Math.min(...ys), height = Math.max(...ys) - min
  let best, score = 0
  for (const offset of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const y = min + offset * height
    const xs = spans(rings, y)
    for (let i = 1; i < xs.length; i += 2) {
      const width = xs[i] - xs[i - 1]
      const weight = width * (1 - Math.abs(offset - 0.5))
      if (weight > score) {
        best = { x: (xs[i] + xs[i - 1]) / 2, y, width, height }
        score = weight
      }
    }
  }
  return best
}

export function planRooms(walls, plan) {
  const nodes = graph(walls, plan)
  if (!nodes) return null
  const rooms = [], exterior = []
  let open = false
  for (const node of nodes.values()) {
    if (node.edges.length === 1) open = true
    for (const next of node.edges) {
      if (node.visited.has(next)) continue
      const { ring, area } = trace(node, next)
      if (area > epsilon) rooms.push({ rings: [ring], area })
      if (area < -epsilon) exterior.push({ ring, area: -area })
      if (rooms.length > 500) return null
    }
  }
  // Subtract disconnected inner loops from the smallest enclosing face.
  rooms.sort((a, b) => a.area - b.area)
  for (const { ring, area } of exterior) {
    const { x, y } = ring[0]
    const parent = rooms.find(room => room.area > area + epsilon &&
      spans([room.rings[0]], y).filter(value => value > x).length % 2 === 1)
    if (parent) {
      parent.rings.push(ring)
      parent.area -= area
    }
  }
  for (const room of rooms) room.label = labelPoint(room.rings)
  rooms.sort((a, b) => b.area - a.area)
  return { rooms, open, total: rooms.reduce((sum, room) => sum + room.area, 0) }
}

// Manual outlines are independent of the wall graph. Use normalised coordinates
// so a saved drawing needs neither the original image nor screen coordinates.
export const outlineLimit = 50
export const cornerLimit = 100

export function outlineRoom(points, plan) {
  if (!Array.isArray(points) || points.length < 3 || points.length > cornerLimit) return null
  if (points.some(p => !p || ![p.x, p.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1))) return null
  const ring = points.map(p => ({ x: p.x * plan.imageWidth, y: p.y * plan.imageHeight }))
  const side = (a, b, p) => cross(b.x - a.x, b.y - a.y, p.x - a.x, p.y - a.y)
  const separate = (a, b, c, d) => Math.max(a, b) < Math.min(c, d) || Math.max(c, d) < Math.min(a, b)
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring.at(i - 1), b = ring[i]
    if (Math.hypot(a.x - b.x, a.y - b.y) < epsilon) return null
    sum += cross(a.x, a.y, b.x, b.y)
    for (let j = 0; j < i - 1; j++) {
      if (i === ring.length - 1 && j === 0) continue
      const c = ring.at(j - 1), d = ring[j]
      if (separate(a.x, b.x, c.x, d.x) || separate(a.y, b.y, c.y, d.y)) continue
      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return null
    }
  }
  if (Math.abs(sum) < epsilon) return null
  return { rings: [ring], area: Math.abs(sum) / 2, label: labelPoint([ring]) }
}
