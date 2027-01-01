import { angleOf, itemDimensions, itemScale } from "./furniture.js"

export const stairColors = { oak: "#bf8651", walnut: "#80533e", stone: "#aba9a5" }
export const defaultStair = { x: 0.5, y: 0.5, run: 22, width: 7, steps: 15, rotation: 0, finish: "oak" }

export function levelRise(level) {
  return level.walls.reduce((max, wall) => Math.max(max, (wall.height ?? 0.08) * 500), 0) || 40
}

// Center coordinates are relative to the drawing. Run and width use the same
// unit on both axes, including when a narrow drawing is rotated.
export function stairFootprint(stair, plan) {
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  const w = plan.imageWidth * unit, d = plan.imageHeight * unit
  const scale = Math.min(5, Math.min(w, d) / 46)
  const run = stair.run * scale, width = stair.width * scale
  const angle = stair.rotation * Math.PI / 180
  const vertical = stair.rotation % 180 !== 0
  return { x: stair.x * w, z: stair.y * d, run, width, angle, w, d, unit,
    dx: Math.round(Math.cos(angle)), dz: Math.round(Math.sin(angle)),
    halfX: (vertical ? width : run) / 2, halfZ: (vertical ? run : width) / 2 }
}

export function constrainStair(stair, plan) {
  const { halfX, halfZ, w, d } = stairFootprint(stair, plan)
  const fit = (x, edge) => Math.max(edge, Math.min(1 - edge, x))
  return { ...stair, x: fit(stair.x, halfX / w), y: fit(stair.y, halfZ / d) }
}

export function readStair({ x, y, run, width, steps, rotation, finish }, plan) {
  const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max
  if (!Number.isFinite(x) || !Number.isFinite(y) || !integer(run, 10, 40) || !integer(width, 4, 14) ||
      !integer(steps, 8, 24) || ![0, 90, 180, 270].includes(rotation) ||
      typeof finish !== "string" || !Object.hasOwn(stairColors, finish)) throw new Error("Invalid staircase.")
  const stair = { x, y, run, width, steps, rotation, finish }
  const clipped = constrainStair(stair, plan)
  if (clipped.x !== x || clipped.y !== y) throw new Error("Staircase outside plan.")
  return stair
}

export function floorFlights(levels, active, plan) {
  return linkedFlights(plan, active, levels[active - 1]?.stair, levels[active - 1]?.walls,
    levels[active]?.stair, levels[active]?.walls)
}

export function linkedFlights(plan, active, below, lowerWalls, above, currentWalls) {
  const flights = []
  for (const [stair, walls, up] of [[below, lowerWalls, false], [above, currentWalls, true]]) {
    if (!stair) continue
    flights.push({ ...stairFootprint(stair, plan), stair, rise: levelRise({ walls }),
      up, destination: active + (up ? 1 : -1) })
  }
  return flights
}

export function landing(flight, distance) {
  const sign = flight.up ? -1 : 1
  const offset = sign * (flight.run / 2 + distance)
  return { x: flight.x + offset * flight.dx, z: flight.z + offset * flight.dz,
    heading: flight.angle + sign * Math.PI / 2 }
}

// Intersect each wall centerline with the stair rectangle expanded by wall thickness.
function crosses(a, b, r, s, halfX, halfZ) {
  let start = 0, end = 1
  for (const [value, delta, extent] of [[a, r, halfX], [b, s, halfZ]]) {
    if (!delta) {
      if (Math.abs(value) > extent) return false
      continue
    }
    const left = (-extent - value) / delta, right = (extent - value) / delta
    start = Math.max(start, Math.min(left, right))
    end = Math.min(end, Math.max(left, right))
  }
  return start <= end
}

export function stairConflict(stair, plan, levels, active) {
  const { x, z, w, d, unit, dx, dz, halfX, halfZ } = stairFootprint(stair, plan)
  const pad = Math.min(10, w / 30, d / 30)
  const a = halfX + Math.abs(dx) * pad, b = halfZ + Math.abs(dz) * pad
  if (x < a || x > w - a || z < b || z > d - b) return "Leave space for both landings."
  for (const i of [active - 1, active + 1]) {
    if (!levels[i]?.stair) continue
    const other = stairFootprint(levels[i].stair, plan)
    if (Math.abs(x - other.x) < a + other.halfX && Math.abs(z - other.z) < b + other.halfZ) {
      return "Staircases overlap on a shared floor."
    }
  }
  for (const i of [active, active + 1]) {
    for (const wall of levels[i].walls) {
      const pad = 250 * wall.thickness
      if (crosses(wall.x1 * w - x, wall.y1 * d - z, (wall.x2 - wall.x1) * w, (wall.y2 - wall.y1) * d,
        a + pad, b + pad)) return "Check the wall clearance on Floor " + (i + 1) + "."
    }
    for (const item of levels[i].furniture) {
      const shape = itemDimensions(item), size = itemScale(plan, item) * unit / 2
      const c = Math.abs(Math.cos(angleOf(item))), s = Math.abs(Math.sin(angleOf(item)))
      if (Math.abs(item.x * w - x) < a + size * (c * shape.width + s * shape.depth) &&
          Math.abs(item.y * d - z) < b + size * (s * shape.width + c * shape.depth)) {
        return "Check the furniture clearance on Floor " + (i + 1) + "."
      }
    }
  }
  return ""
}

export function suggestStair(plan, levels, active) {
  for (const rotation of [0, 90]) for (const x of [0.5, 0.25, 0.75, 0.15, 0.85, 0.35, 0.65]) {
    for (const y of [0.5, 0.25, 0.75, 0.15, 0.85, 0.35, 0.65]) {
      const trial = { ...defaultStair, x, y, rotation }
      if (!stairConflict(trial, plan, levels, active)) return trial
    }
  }
  return { ...defaultStair }
}
