import { angleOf, itemDimensions, itemScale } from "./furniture.js"
import { planGeometry, typicalWallHeight } from "./planGeometry.js"
import { doorLayout } from "./openingParts.js"
import { roomAt } from "./planFinishes.js"
import { landing } from "./stairs.js"

function obstacle(x, z, angle, width, depth) {
  const c = Math.cos(angle), s = Math.sin(angle)
  const w = width / 2, d = depth / 2
  return { x, z, c, s, w, d, ex: Math.abs(c) * w + Math.abs(s) * d, ez: Math.abs(c) * d + Math.abs(s) * w }
}

// Circle against an oriented rectangle. Reject distant objects before
// transforming the player position into the obstacle's local coordinates.
function touches(box, x, z, radius) {
  const dx = x - box.x, dz = z - box.z
  if (Math.abs(dx) >= box.ex + radius || Math.abs(dz) >= box.ez + radius) return false
  const u = Math.max(0, Math.abs(dx * box.c - dz * box.s) - box.w)
  const v = Math.max(0, Math.abs(dx * box.s + dz * box.c) - box.d)
  return u * u + v * v < radius * radius
}

function doorParts(frame) {
  const { x, z, angle, width, thickness } = frame
  const { point, leaf, t, radians, rail } = doorLayout(frame)
  const place = (u, v, a, w, d) => obstacle(x + u * Math.cos(angle) + v * Math.sin(angle),
    z - u * Math.sin(angle) + v * Math.cos(angle), a, w, d)
  const [u, v] = point(leaf / 2)
  return {
    panel: place(u, v, angle - radians, leaf, t),
    jambs: [-1, 1].map(sign => place(sign * (width - rail) / 2, 0, angle, rail, thickness + rail)),
  }
}

export function createWalkWorld({ walls, furniture = [], imageWidth, imageHeight, rooms = [], scale, flights = [] }) {
  const plan = { imageWidth, imageHeight }
  const { width, depth, boxes, openings } = planGeometry(walls, imageWidth, imageHeight)
  const unit = 500 / Math.max(imageWidth, imageHeight)
  const typical = typicalWallHeight(walls)
  // Use a 1.6 m viewpoint on calibrated drawings, capped below the lintels
  // of layouts that still have the default estimated wall height.
  const eye = scale ? Math.min(typical * 0.64, 1.6 * unit / scale.metersPerPixel) : typical * 0.6
  const radius = eye * 0.13
  const obstacles = []
  for (const b of boxes) {
    if (b.y - b.height / 2 < eye) obstacles.push(obstacle(b.x, b.z, b.angle, b.length, b.thickness))
  }
  const footprints = furniture.filter(item => item.kind !== "rug" && !item.anchor).map(item => {
    const size = itemScale(plan, item) * unit, design = itemDimensions(item)
    return obstacle(item.x * width, item.y * depth, -angleOf(item), size * design.width, size * design.depth)
  })
  obstacles.push(...footprints)
  for (const f of flights) obstacles.push(obstacle(f.x, f.z, 0, f.halfX * 2, f.halfZ * 2))
  const doors = []
  for (const frame of openings) {
    if (frame.kind !== "door") continue
    const { jambs, panel } = doorParts(frame)
    obstacles.push(...jambs, panel)
    doors.push({ frame, panel })
  }
  function clear(x, z, r = radius, ignore) {
    if (x < r || z < r || x > width - r || z > depth - r) return false
    for (const box of obstacles) if (box !== ignore && touches(box, x, z, r)) return false
    return true
  }

  // Prefer an interior point near the center of the largest available room.
  // A bounded grid also works for broken outlines and disconnected drawings.
  function startPoint() {
    for (const { label } of rooms) {
      const x = label.x * unit, z = label.y * unit
      if (clear(x, z, radius * 2)) return { x, z }
    }
    let best, score = Infinity
    for (let i = 0; i < 25; i++) for (let j = 0; j < 25; j++) {
      const x = (i + 0.5) * width / 25, z = (j + 0.5) * depth / 25
      if (!clear(x, z)) continue
      const inside = !rooms.length || roomAt(rooms, x / unit, z / unit) !== -1
      const cost = Math.hypot(x - width / 2, z - depth / 2) + (inside ? 0 : 500) +
        (clear(x, z, 2 * radius) ? 0 : 100)
      if (cost < score) {
        score = cost
        best = { x, z }
      }
    }
    return best
  }

  const start = startPoint()
  if (!start) return null
  const player = { ...start, heading: 0, pitch: -0.12 }
  function relocate(x, z) {
    if (!clear(x, z)) return false
    player.x = x
    player.z = z
    return true
  }
  function reset(x = start.x, z = start.z, heading = 0) {
    if (!relocate(x, z)) return false
    player.heading = heading
    player.pitch = -0.12
    return true
  }
  function move(forward, right, seconds) {
    const length = Math.hypot(forward, right)
    if (!length) return
    const distance = Math.min(seconds, 0.08) * eye * 0.95
    const count = Math.max(1, Math.ceil(distance / (radius * 0.45)))
    const unit = distance / (length * count)
    const s = Math.sin(player.heading), c = Math.cos(player.heading)
    const dx = (forward * s + right * c) * unit, dz = (right * s - forward * c) * unit
    for (let i = 0; i < count; i++) {
      if (!relocate(player.x + dx, player.z + dz)) {
        // Slide along nearby surfaces instead of sticking at oblique angles.
        if (!relocate(player.x + dx, player.z)) relocate(player.x, player.z + dz)
      }
    }
  }
  function nearbyDoor() {
    let closest, distance = eye * 1.24
    for (const door of doors) {
      const { frame } = door
      const d = Math.hypot(frame.x - player.x, frame.z - player.z)
      if (d > distance + frame.width / 2 + frame.thickness / 2) continue
      const local = (player.x - frame.x) * Math.cos(frame.angle) - (player.z - frame.z) * Math.sin(frame.angle)
      const along = Math.max(-frame.width / 2, Math.min(frame.width / 2, local))
      const dx = frame.x + along * Math.cos(frame.angle) - player.x
      const dz = frame.z - along * Math.sin(frame.angle) - player.z
      const gap = Math.max(0, Math.hypot(dx, dz) - frame.thickness / 2)
      if (gap >= distance) continue
      const steps = Math.ceil(gap / radius)
      let blocked = false
      for (let i = 1; i < steps; i++) {
        const k = i * radius / Math.hypot(dx, dz)
        if (!clear(player.x + k * dx, player.z + k * dz, radius * 0.6, door.panel)) {
          blocked = true
          break
        }
      }
      if (!blocked) {
        distance = gap
        closest = door
      }
    }
    return closest
  }
  function toggleDoor() {
    const door = nearbyDoor()
    if (!door) return false
    const { frame, panel } = door
    const options = { ...frame.options, angle: frame.options.angle >= 85 ? 0 : 90 }
    const next = doorParts({ ...frame, options })
    if (touches(next.panel, player.x, player.z, radius)) return false
    frame.options = options
    Object.assign(panel, next.panel)
    return true
  }
  function nearbyStair() {
    return flights.find(f => {
      const end = landing(f, radius * 1.5)
      const distance = Math.hypot(end.x - player.x, end.z - player.z)
      if (distance > eye * 0.95) return false
      const steps = Math.ceil(distance / radius)
      for (let i = 1; i <= steps; i++) {
        if (!clear(player.x + (end.x - player.x) * i / steps, player.z + (end.z - player.z) * i / steps)) return false
      }
      return true
    })
  }
  function arrive(stair) {
    const f = flights.find(item => item.stair === stair)
    if (!f) return false
    for (const factor of [3, 2, 1.5]) {
      const point = landing(f, radius * factor)
      if (reset(point.x, point.z, point.heading + Math.PI)) return true
    }
    return false
  }
  return { player, start, width, depth, eye, radius, footprints, openings, boxes, clear, move, relocate, reset, nearbyDoor,
    toggleDoor, nearbyStair, arrive }
}
