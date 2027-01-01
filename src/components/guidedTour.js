import { planRooms } from "./planRooms.js"
import { roomAt } from "./planFinishes.js"
import { roomLabels } from "./roomLabels.js"
import { floorFlights } from "./stairs.js"
import { createWalkWorld } from "./walkWorld.js"

export const stopDuration = 6000
const mix = (a, b, t) => a + (b - a) * t

// Compose a view from the edge of the room toward its interior. A fixed
// sampling budget keeps planning independent of the source image resolution.
function viewpoint(world, room, unit) {
  const { label, rings } = room
  if (!label) return null
  const xs = rings[0].map(p => p.x), ys = rings[0].map(p => p.y)
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys)
  const inside = (x, z) => roomAt([room], x / unit, z / unit) === 0
  const cx = label.x * unit, cz = label.y * unit
  let best, score = -1
  function consider(x, z) {
    if (!inside(x, z) || !world.clear(x, z)) return
    const distance = Math.hypot(cx - x, cz - z)
    const dx = distance ? (cx - x) / distance : 0
    const dz = distance ? (cz - z) / distance : -1
    // Penalize views across the cutout of an irregular or nested room.
    let sight = 0
    for (let step = 1; step <= 8; step++) {
      if (!inside(mix(x, cx, step / 8), mix(z, cz, step / 8))) break
      sight++
    }
    const padding = world.clear(x, z, world.radius * 1.8) ? 1 : 0.7
    const quality = (distance + 1) * padding * (sight / 8) ** 2
    if (quality <= score) return
    score = quality
    best = { x, z, dx, dz, distance }
  }
  for (const a of [0.13, 0.87, 0.3, 0.7, 0.5]) {
    for (const b of [0.87, 0.13, 0.7, 0.3, 0.5]) consider(mix(left, right, a) * unit, mix(top, bottom, b) * unit)
  }
  consider(cx, cz)
  if (!best) return null
  const { x, z, dx, dz, distance } = best
  const stride = Math.min(distance * 0.36, world.eye * 0.48) / 10
  let advance = 0
  for (let i = 1; i <= 10; i++) {
    const px = x + dx * i * stride, pz = z + dz * i * stride
    if (!inside(px, pz) || !world.clear(px, pz, world.radius + stride)) break
    advance = i * stride
  }
  const pitch = -Math.min(0.45, Math.atan2(world.eye * 0.58, Math.max(distance, world.eye)))
  return { x, z, advance, heading: Math.atan2(dx, -dz), pitch }
}

export function planTour(levels, plan, scale) {
  const stops = []
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  levels.forEach((level, floor) => {
    if (!level.walls.length && !level.furniture.length) return
    const rooms = planRooms(level.walls, plan)?.rooms ?? []
    const flights = floorFlights(levels, floor, plan)
    const world = createWalkWorld({ ...plan, ...level, rooms, scale, flights })
    if (!world) return
    const { radius, eye } = world
    const labels = roomLabels(rooms, level.furniture, level.roomNames, plan, scale)
    for (const [index, room] of rooms.entries()) {
      const view = viewpoint(world, room, unit)
      if (!view) continue
      const { name, area } = labels[index]
      stops.push({ ...view, floor, radius, eye, name, area: scale ? area : null, rings: room.rings })
    }
    // An open plan can still be explored from the normal walk start.
    if (!rooms.length) {
      const { x, z } = world.start
      const heading = Math.atan2(world.width / 2 - x, z - world.depth / 2)
      stops.push({ x, z, heading, pitch: -0.22, advance: 0, floor, radius, eye, name: "Floor overview" })
    }
  })
  return stops
}

export function tourPose(stop, fraction, reduced) {
  const t = reduced ? 0.5 : Math.min(1, Math.max(0, fraction))
  const eased = t * t * (3 - 2 * t)
  return {
    x: stop.x + Math.sin(stop.heading) * eased * stop.advance,
    z: stop.z - Math.cos(stop.heading) * eased * stop.advance,
    heading: stop.heading + (eased - 0.5) * 0.85,
    pitch: stop.pitch + (eased - 0.5) * 0.08,
  }
}
