import { endpoint, snapPoint } from "./floorEditing.js"

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
const inside = n => n >= -1e-7 && n <= 1 + 1e-7
const unit = n => Math.max(0, Math.min(1, n))

// Build the references once per drag. Drawing pixels have equal units on
// both axes, unlike normalized plan coordinates or browser screen pixels.
export function wallReferences(plan, walls, skip) {
  const px = p => ({ x: p.x * plan.imageWidth, y: p.y * plan.imageHeight })
  const segments = []
  for (const wall of walls) {
    if (wall === skip) continue
    const a = px(endpoint(wall, 1)), b = px(endpoint(wall, 2))
    const length = distance(a, b)
    if (length) segments.push({ a, b, length, ux: (b.x - a.x) / length, uy: (b.y - a.y) / length })
  }
  return { plan, walls, skip, px, segments }
}

// Find a nearby endpoint on each axis. Prefer short extension lines on ties.
function track(points, segments, tolerance) {
  const hits = {}
  for (const { a, b } of segments) {
    for (const target of [a, b]) for (const p of points) {
      for (const axis of ["x", "y"]) {
        const offset = target[axis] - p[axis]
        if (Math.abs(offset) > tolerance) continue
        const best = hits[axis]
        if (!best || Math.abs(offset) < Math.abs(best.offset) ||
            (Math.abs(offset) === Math.abs(best.offset) && distance(p, target) < distance(best.p, best.target))) {
          hits[axis] = { p, target, offset }
        }
      }
    }
  }
  return hits
}

function extensions(hits, dx, dy) {
  const lines = []
  for (const key of ["x", "y"]) {
    const hit = hits[key]
    if (!hit) continue
    const p = { x: hit.p.x + dx, y: hit.p.y + dy }
    if (Math.abs(p[key] - hit.target[key]) < 1e-6 && distance(hit.target, p) > 0.5)
      lines.push([hit.target, p])
  }
  return lines
}

// Track a rigid translation using either end, without changing the span.
export function moveGuides(refs, from, to, tolerance) {
  const { px, plan, segments, skip } = refs
  const w = plan.imageWidth, h = plan.imageHeight
  const dx = (to.x - from.x) * w, dy = (to.y - from.y) * h
  const points = [px(endpoint(skip, 1)), px(endpoint(skip, 2))]
  const moved = points.map(p => ({ x: p.x + dx, y: p.y + dy }))
  const hits = track(moved, segments, tolerance)
  const offset = (key, max) => {
    const shift = hits[key]?.offset ?? 0
    return moved.every(p => inside((p[key] + shift) / max)) ? shift : 0
  }
  const x = offset("x", w), y = offset("y", h)
  const point = { x: to.x + x / w, y: to.y + y / h }
  const valid = moved.every(p => inside((p.x + x) / w) && inside((p.y + y) / h))
  return { point, lines: valid ? extensions(hits, x, y) : [] }
}

function direction(origin, cursor, segments, tolerance) {
  const dx = cursor.x - origin.x, dy = cursor.y - origin.y
  const length = Math.hypot(dx, dy)
  // Cap angular attraction at four degrees even for short walls.
  const limit = Math.min(tolerance, length * Math.sin(Math.PI / 45))
  let best
  for (const ref of segments) {
    const { ux, uy, a } = ref
    const dot = dx * ux + dy * uy, cross = dy * ux - dx * uy
    const perpendicular = Math.abs(dot) < Math.abs(cross)
    const error = Math.abs(perpendicular ? dot : cross)
    if (error > limit) continue
    const sign = Math.sign(perpendicular ? cross : dot)
    const x = sign * (perpendicular ? -uy : ux), y = sign * (perpendicular ? ux : uy)
    const span = Math.abs(perpendicular ? cross : dot)
    const equal = !perpendicular && Math.abs(span - ref.length) <= tolerance
    // A wall starting halfway along another wall should report a right
    // angle to that wall before a parallel match across the room.
    const along = Math.min(ref.length, Math.max(0, (origin.x - a.x) * ux + (origin.y - a.y) * uy))
    const near = Math.hypot(origin.x - a.x - along * ux, origin.y - a.y - along * uy)
    const rank = equal ? 0 : near < 0.5 ? (perpendicular ? 1 : 2) : (perpendicular ? 4 : 3)
    if (best && (error > best.error + 1e-6 || (Math.abs(error - best.error) < 1e-6 &&
        (rank > best.rank || (rank === best.rank && near >= best.near))))) continue
    best = { x, y, span, equal, perpendicular, ref, error, near, rank }
  }
  return best
}

export function pointGuides(refs, pointer, tolerance, anchor) {
  const { plan, walls, skip, px, segments } = refs
  const w = plan.imageWidth, h = plan.imageHeight
  const raw = { x: unit(pointer.x), y: unit(pointer.y) }
  const cursor = px(raw), origin = anchor && px(anchor)
  const hits = tolerance ? track([cursor], segments, tolerance * 0.75) : {}
  let x = cursor.x + (hits.x?.offset ?? 0), y = cursor.y + (hits.y?.offset ?? 0)
  const angle = origin && tolerance && distance(origin, cursor) > tolerance
    ? direction(origin, cursor, segments, tolerance) : null
  if (angle) {
    const span = angle.equal ? angle.ref.length : angle.span
    // Keep the free axis available for matching a remote endpoint.
    if (angle.y !== 0 || angle.equal) x = origin.x + angle.x * span
    if (angle.x !== 0 || angle.equal) y = origin.y + angle.y * span
  } else if (origin && tolerance) {
    const dx = Math.abs(cursor.x - origin.x), dy = Math.abs(cursor.y - origin.y)
    if (dx < Math.min(dy, tolerance)) x = origin.x
    else if (dy < tolerance) y = origin.y
  }
  const candidate = inside(x / w) && inside(y / h) ? { x: unit(x / w), y: unit(y / h) } : raw
  // Exact corners take priority over inferred directions. Keep joins on
  // existing walls and never report a constraint lost to a stronger snap.
  let corner, nearest = tolerance
  if (tolerance) for (const { a, b } of segments) {
    for (const p of [a, b]) {
      const d = distance(cursor, p)
      if (d < nearest) { corner = p; nearest = d }
    }
  }
  const point = corner ? { x: corner.x / w, y: corner.y / h }
    : snapPoint(candidate, plan, walls, tolerance, null, skip)
  const end = px(point)
  const lines = extensions(hits, end.x - cursor.x, end.y - cursor.y)
  const guide = { point, end, lines }
  if (!origin) return guide
  const dx = end.x - origin.x, dy = end.y - origin.y
  guide.origin = origin
  guide.length = Math.hypot(dx, dy)
  guide.degrees = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 180
  if (angle && Math.abs(dx * angle.y - dy * angle.x) < 1e-6) {
    const { ref, perpendicular } = angle
    guide.reference = [ref.a, ref.b]
    guide.relation = perpendicular ? "Perpendicular" : "Parallel"
    guide.equal = !perpendicular && Math.abs(guide.length - ref.length) < 1e-6
  } else if (tolerance && (Math.abs(dx) < 1e-6 || Math.abs(dy) < 1e-6)) {
    guide.relation = Math.abs(dx) < 1e-6 ? "Vertical" : "Horizontal"
  }
  return guide
}
