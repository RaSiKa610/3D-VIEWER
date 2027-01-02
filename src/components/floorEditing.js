import { readFurniture } from "./furniture.js"
import { validCalibration } from "./planMeasurements.js"
import { outlineRoom, outlineLimit } from "./planRooms.js"
import { plainPlan, readFinish, readSurfaces, readTiles, packLevel, styledWall, wallKeys } from "./planFinishes.js"
import { openingLimit, readOpenings, withOpenings } from "./wallOpenings.js"
import { defaultLighting, readLighting } from "./floorLighting.js"
import { floorData, floorLimit, startBuilding } from "./building.js"
import { readStair } from "./stairs.js"
import { defaultRoof, readRoof } from "./roofSettings.js"
import { defaultYard, readYard } from "./landscape.js"
import { readRoomNames } from "./roomLabels.js"

export const wallLimit = 1500
export const defaultHeight = 0.08

export function wallLength(wall, plan) {
  return Math.hypot((wall.x2 - wall.x1) * plan.imageWidth, (wall.y2 - wall.y1) * plan.imageHeight)
}

const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v))
export const endpoint = (wall, end) => ({ x: wall["x" + end], y: wall["y" + end] })

export function snapPoint(point, plan, walls, tolerance, anchor, skip) {
  const { imageWidth: w, imageHeight: h } = plan
  const x = clamp(point.x), y = clamp(point.y)
  if (!tolerance) return { x, y }
  // Vertices take priority over projections onto the nearest wall.
  let best, distance = tolerance
  for (const wall of walls) {
    if (wall === skip) continue
    for (const end of [1, 2]) {
      const p = endpoint(wall, end)
      const d = Math.hypot((x - p.x) * w, (y - p.y) * h)
      if (d < distance) { best = p; distance = d }
    }
  }
  if (best) return best
  let px = x, py = y
  if (anchor) {
    const dx = Math.abs(x - anchor.x) * w, dy = Math.abs(y - anchor.y) * h
    if (dx < Math.min(dy, tolerance)) px = anchor.x
    else if (dy < tolerance) py = anchor.y
  }
  for (const wall of walls) {
    if (wall === skip) continue
    const dx = (wall.x2 - wall.x1) * w, dy = (wall.y2 - wall.y1) * h
    const t = clamp(((px - wall.x1) * w * dx + (py - wall.y1) * h * dy) / (dx * dx + dy * dy))
    const p = { x: wall.x1 + t * dx / w, y: wall.y1 + t * dy / h }
    const d = Math.hypot((px - p.x) * w, (py - p.y) * h)
    if (d < distance) { best = p; distance = d }
  }
  return best ?? { x: px, y: py }
}

export function dragWall(walls, index, end, from, to, plan, tolerance, resolved = false) {
  const wall = walls[index]
  let moved
  if (end) {
    const point = resolved ? to : snapPoint(to, plan, walls, tolerance, endpoint(wall, 3 - end), wall)
    moved = { ...wall, ["x" + end]: point.x, ["y" + end]: point.y }
  } else {
    const dx = clamp(to.x - from.x, -Math.min(wall.x1, wall.x2), 1 - Math.max(wall.x1, wall.x2))
    const dy = clamp(to.y - from.y, -Math.min(wall.y1, wall.y2), 1 - Math.max(wall.y1, wall.y2))
    moved = { ...wall, x1: clamp(wall.x1 + dx), x2: clamp(wall.x2 + dx), y1: clamp(wall.y1 + dy), y2: clamp(wall.y2 + dy) }
  }
  // Work from the pointer-down snapshot to avoid accumulating rounding errors.
  const result = walls.map((other, i) => {
    if (i === index) return moved
    if (!tolerance) return other
    let next = other
    for (const a of end ? [end] : [1, 2]) {
      for (const b of [1, 2]) {
        const dx = (wall["x" + a] - other["x" + b]) * plan.imageWidth
        const dy = (wall["y" + a] - other["y" + b]) * plan.imageHeight
        if (Math.hypot(dx, dy) < 0.5) {
          next = { ...next, ["x" + b]: moved["x" + a], ["y" + b]: moved["y" + a] }
        }
      }
    }
    return next
  })
  return result.some((item, i) => item !== walls[i] && wallLength(item, plan) < 1) ? walls : result
}

export function startHistory(walls, furniture = [], calibration = null, outlines = [], surfaces = plainPlan,
  lighting = defaultLighting) {
  return startBuilding({ walls, furniture, calibration, outlines, surfaces, lighting })
}

export { editBuilding as editHistory } from "./building.js"

// Rebuild fitted dimensions from the wall instead of trusting cached geometry.
function planJSON(key,value) {
  return key === "fit" ? undefined : value
}

export function saveFloorPlan(plan, walls, furniture = [], calibration = plan.calibration ?? null,
  outlines = plan.outlines ?? [], surfaces = plan.surfaces ?? plainPlan, lighting = plan.lighting ?? defaultLighting,
  roomNames = plan.roomNames ?? []) {
  const { imageWidth, imageHeight } = plan
  const multiple = walls.some(w => w.openings !== undefined)
  const lit = lighting !== defaultLighting
  const styled = lit || multiple || surfaces.floor || surfaces.walls || surfaces.rooms.length || walls.some(styledWall)
  const precise = styled || calibration || outlines.length > 0 || furniture.some(item => !Number.isInteger(item.scale))
  const data = { type: "bluaxoon-floor", version: precise ? 3 : furniture.length ? 2 : 1, imageWidth, imageHeight, walls }
  if (precise) data.calibration = calibration
  if (styled) {
    data.version = lit ? 6 : multiple ? 5 : 4
    data.surfaces = surfaces
  }
  if (lit) data.lighting = lighting
  if (roomNames.length) data.roomNames = roomNames
  if (outlines.length) data.outlines = outlines
  if (precise || furniture.length) data.furniture = furniture
  return new Blob([JSON.stringify(packLevel(data),planJSON)], { type: "application/json" })
}

export function saveBuilding(plan, state) {
  const { active, levels, calibration, walls, furniture, outlines, surfaces, lighting } = state
  const yard = state.yard && state.yard !== defaultYard ? state.yard : undefined
  const roof = !yard && state.roof === defaultRoof ? undefined : state.roof
  if (levels.length === 1 && !roof) return saveFloorPlan(plan, walls, furniture, calibration, outlines, surfaces, lighting, state.roomNames)
  const { imageWidth, imageHeight } = plan
  const data = { type: "bluaxoon-floor", version: yard ? 9 : roof ? 8 : 7, imageWidth, imageHeight, calibration, active, roof, yard,
    levels: levels.map(level => packLevel(floorData(level))) }
  return new Blob([JSON.stringify(data,planJSON)], { type: "application/json" })
}

const levelBytes = 2 * 1024 * 1024

export async function readPlanFile(file) {
  if (file.size > levelBytes * floorLimit) throw new Error()
  const data = JSON.parse(await file.text())
  if (![7, 8, 9].includes(data.version) && file.size > levelBytes) throw new Error()
  return data
}

export async function readFloorPlan(file) {
  try {
    return parseFloorPlan(await readPlanFile(file))
  } catch {
    throw new Error("Choose a valid Bluaxoon floor plan JSON file.")
  }
}

export function parseFloorPlan(data) {
  if (![7, 8, 9].includes(data.version)) return readLevel(data)
  const { active, levels, type, imageWidth, imageHeight, calibration } = data
  const roof = data.version >= 8 ? readRoof(data.roof) : undefined
  const yard = data.version === 9 ? readYard(data.yard, { imageWidth, imageHeight }) : undefined
  if (!Array.isArray(levels) || levels.length < (roof ? 1 : 2) || levels.length > floorLimit ||
      !Number.isInteger(active) || !levels[active]) throw new Error()
  const parsed = levels.map((level, i) => {
    const floor = readLevel({ ...level, type, version: 6, imageWidth, imageHeight, calibration })
    if (level.stair != null) {
      if (i === levels.length - 1) throw new Error()
      floor.stair = readStair(level.stair, floor)
    }
    return floorData(floor)
  })
  return { imageWidth, imageHeight, calibration, active, levels: parsed, ...parsed[active],
    ...(roof && { roof }), ...(yard && { yard }) }
}

function readLevel(data) {
  const valid = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
  const { type, version, imageWidth, imageHeight, walls, furniture, calibration, outlines, surfaces, lighting } = data
  const plan = { imageWidth, imageHeight }
  if (type !== "bluaxoon-floor" || ![1, 2, 3, 4, 5, 6].includes(version) || !Array.isArray(walls) || walls.length > wallLimit ||
      ![imageWidth, imageHeight].every(n => Number.isInteger(n) && valid(n, 1, 100000))) throw new Error()
  const tiles = version >= 4 ? readTiles(surfaces) : []
  if (version >= 4) plan.surfaces = readSurfaces(surfaces, tiles)
  if (data.roomNames !== undefined) plan.roomNames = readRoomNames(data.roomNames)
  if (version >= 3 && calibration !== null) {
    if (!validCalibration(calibration)) throw new Error()
    plan.calibration = { metersPerPixel: calibration.metersPerPixel, unit: calibration.unit }
  }
  if (version >= 3 && outlines !== undefined) {
    if (!Array.isArray(outlines) || outlines.length > outlineLimit) throw new Error()
    plan.outlines = outlines.map(points => {
      if (!outlineRoom(points, plan)) throw new Error()
      return points.map(({ x, y }) => ({ x, y }))
    })
  }
  let count = 0
  plan.walls = walls.map(source => {
    const { x1, x2, y1, y2, thickness, height = defaultHeight, opening, openings } = source
    const wall = { x1, x2, y1, y2, thickness, height }
    if (version >= 4) for (const key of wallKeys) {
      if (source[key] !== undefined) wall[key] = readFinish(source[key], tiles, true)
    }
    if (![x1,x2,y1,y2].every(n => valid(n, 0, 1)) || !wallLength(wall, plan) ||
        !valid(thickness, 0.000001, 1) || !valid(height, 0.005, 0.5)) throw new Error()
    const list = readOpenings({ opening, openings }, version)
    count += list.length
    if (count > openingLimit) throw new Error()
    return withOpenings(wall, list)
  })
  plan.furniture = version >= 2 ? readFurniture(furniture, plan, version >= 3) : []
  if (version >= 6) plan.lighting = readLighting(lighting,plan)
  return plan
}

export const samplePlan = {
  imageWidth: 1000, imageHeight: 700,
  walls: [
    [100, 85, 550, 85, "window"], [550, 85, 900, 85], [900, 85, 900, 380, "window"],
    [900, 380, 900, 615], [900, 615, 550, 615, "window"], [550, 615, 100, 615, "door"],
    [100, 615, 100, 85, "window"], [550, 85, 550, 380, "door"],
    [550, 380, 550, 615, "door"], [550, 380, 900, 380],
  ].map(([x1, y1, x2, y2, kind], i) => ({
    x1: x1 / 1000, x2: x2 / 1000, y1: y1 / 700, y2: y2 / 700, thickness: i < 7 ? 0.018 : 0.012,
    ...(kind && { opening: { kind, center: 0.5, width: kind === "door" ? 0.26 : 0.42 } }),
  })),
}
