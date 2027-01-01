import { floorFlights, landing, stairConflict } from "./stairs.js"
import { createWalkWorld } from "./walkWorld.js"
import { planRooms } from "./planRooms.js"
import { createFloorLayer } from "./floorLayer.js"
import { createCeiling, disposeCover, floorCover } from "./coverMeshes.js"

const mix = (a, b, t) => a + (b - a) * t
const clamp = t => Math.min(1, Math.max(0, t))
const smooth = t => t * t * (3 - 2 * t)

// Approach the same clear point used by nearbyStair, turn through the
// shortest angle, then follow the centerline and walk onto the landing.
export function stairPath(world, flight, target) {
  const start = { ...world.player }
  const { up, rise, run, dx, dz, stair } = flight
  const sign = up ? 1 : -1
  const entry = landing(flight, world.radius * 1.5)
  const end = { ...target.player, heading: entry.heading + Math.PI }
  const delta = end.heading - start.heading
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
  const approach = Math.hypot(entry.x - start.x, entry.z - start.z)
  const align = 300 + 170 * Math.abs(turn) + 280 * approach / world.eye
  const distance = Math.hypot(end.x - entry.x, end.z - entry.z)
  const duration = align + Math.max(1600, Math.min(5100, 125 * stair.steps + 8 * Math.hypot(run, rise)))
  const pitch = up ? -0.07 : -Math.min(1.05, Math.atan2(rise, run) + 0.32)
  function pose(ms) {
    const a = smooth(clamp(ms / align))
    const t = clamp((ms - align) / (duration - align))
    // Ease only near the ends, keeping the pace steady on the steps.
    const edge = Math.min(t, 1 - t)
    const eased = (edge < 0.2 ? edge * edge / 0.4 : edge - 0.1) / 0.8
    const progress = t < 0.5 ? eased : 1 - eased
    const along = distance * progress
    const k = clamp((along - world.radius * 1.5) / run)
    const step = k - 0.35 * Math.sin(k * stair.steps * 2 * Math.PI) / (stair.steps * 2 * Math.PI)
    return {
      x: mix(start.x, entry.x, a) + dx * sign * along,
      z: mix(start.z, entry.z, a) + dz * sign * along,
      y: mix(world.eye, target.eye, k) + sign * rise * step,
      heading: start.heading + turn * a,
      pitch: mix(mix(start.pitch, pitch, a), end.pitch, smooth(clamp((t - 0.73) / 0.27))),
    }
  }
  return { end, duration, pose }
}

export function prepareStairTravel(world, flight, levels, plan, scale) {
  const { destination, up, stair } = flight
  const level = levels[destination]
  if (!level) return { error: "Destination floor unavailable" }
  const error = stairConflict(stair, plan, levels, up ? destination - 1 : destination)
  if (error) return { error }
  const result = planRooms(level.walls, plan)
  const flights = floorFlights(levels, destination, plan)
  const target = createWalkWorld({ ...plan, ...level, rooms: result?.rooms, flights, scale })
  if (!target?.arrive(stair)) return { error: "Landing blocked on Floor " + (destination + 1) }
  return {
    ...stairPath(world, flight, target),
    show(scene, finish) {
      const layer = createFloorLayer(scene, level, plan, result, flights, flight)
      const lid = finish && finish !== "off"
        ? createCeiling(floorCover(level.walls, result, plan), layer.rise, finish, flights.find(f => f.up)) : null
      if (lid) layer.group.add(lid)
      return () => {
        disposeCover(lid)
        layer.dispose()
      }
    },
  }
}
