import { Box3, Frustum, Matrix4, Vector3 } from "three"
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
  const flights = floorFlights(levels, destination, plan)
  const target = createWalkWorld({ ...plan, ...level, rooms: planRooms(level.walls, plan)?.rooms, flights, scale })
  if (!target?.arrive(stair)) return { error: "Landing blocked on Floor " + (destination + 1) }
  return stairPath(world, flight, target)
}

// Only build a neighboring room when its stairwell enters the camera view.
// Keep it for this walk on this level, so turning back needs no rebuild.
export function createStairViews(scene, links, levels, plan, finish) {
  if (!links?.length) return null
  const frustum = new Frustum(), matrix = new Matrix4()
  const views = links.filter(f => levels[f.destination]).map(flight => {
    const { x, z, halfX, halfZ, up, rise, destination } = flight
    const y = up ? rise : 0
    const opening = new Box3(new Vector3(x - halfX, y, z - halfZ), new Vector3(x + halfX, y, z + halfZ))
    // Include a small margin so the next room is ready at the edge of the screen.
    opening.expandByScalar(Math.min(5, flight.width * 0.15))
    let layer, lid
    function build() {
      const level = levels[destination]
      const result = planRooms(level.walls, plan)
      const flights = floorFlights(levels, destination, plan)
      layer = createFloorLayer(scene, level, plan, result, flights, flight)
      if (finish && finish !== "off") {
        lid = createCeiling(floorCover(level.walls, result, plan), layer.rise, finish, flights.find(f => f.up))
        if (lid) layer.group.add(lid)
      }
      // The active floor owns the shadow maps. Looking around should never
      // change its lighting or add extra shadow passes.
      layer.group.traverse(object => { object.castShadow = false })
    }
    return {
      update(eye) {
        // Once the camera crosses the opening the destination surrounds it.
        const visible = (up ? eye >= y - 1 : eye <= y + 1) || frustum.intersectsBox(opening)
        if (visible && !layer) build()
        if (layer) layer.group.visible = visible
      },
      dispose() {
        disposeCover(lid)
        layer?.dispose()
      },
    }
  })
  return {
    update(camera) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const view of views) view.update(camera.position.y)
    },
    dispose() { for (const view of views) view.dispose() },
  }
}
