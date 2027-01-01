import { roomAt } from "./planFinishes.js"

export const lightLimit = 6
export const defaultLighting = { mode: "day", direction: 52, enabled: true, lights: [] }
export const tones = { warm: "#ffbc78", neutral: "#fff1da", cool: "#c7e4ff" }
export const modes = ["day", "dusk", "night"]
export const fixtureNames = { ceiling: "Ceiling", chandelier: "Chandelier", sconce: "Wall light", strip: "LED strip" }
export const wallLight = kind => kind === "strip" || kind === "sconce"
export const hasLamp = item => item?.kind === "nightstand" || item?.kind === "floorLamp"

export function connectLamp(settings, furniture, item) {
  const piece = furniture[item]
  if (!hasLamp(piece) || settings.lights.length >= lightLimit ||
      settings.lights.some(light => light.item === item)) return settings
  const lamp = { ...newLight(piece.x,piece.y), kind: "lamp", item }
  return { ...settings, enabled: true, lights: [...settings.lights, lamp] }
}

// Furniture and wall references are local to one floor. Follow array deletions
// in the same undo entry and never transfer a lamp to the next object.
export function followMounts(floor, next, replaceWalls = false) {
  const { lighting, furniture, walls } = floor
  if (!lighting.lights.length) return lighting
  const lights = lighting.lights.map(light => {
    if (light.kind === "lamp") {
      const item = next.furniture.length < furniture.length ? next.furniture.indexOf(furniture[light.item]) : light.item
      const piece = next.furniture[item]
      if (!hasLamp(piece)) return null
      return light.item === item && light.x === piece.x && light.y === piece.y ? light
        : { ...light, item, x: piece.x, y: piece.y }
    }
    if (!wallLight(light.kind)) return light
    if (replaceWalls) return null
    const wall = next.walls.length < walls.length ? next.walls.indexOf(walls[light.wall]) : light.wall
    return !next.walls[wall] ? null : light.wall === wall ? light : { ...light, wall }
  })
  return lights.every((light,i) => light === lighting.lights[i]) ? lighting : { ...lighting, lights: lights.filter(Boolean) }
}

export function newLight(x, y) {
  return { x, y, tone: "warm", brightness: 80, on: true }
}

// Use the interior label point rather than the centroid, which may fall
// outside an L-shaped room. Room detection orders rooms by area.
export function roomLights(rooms, plan, lights = []) {
  const occupied = new Set(lights.filter(light => !light.blocked)
    .map(light => roomAt(rooms, light.x * plan.imageWidth, light.y * plan.imageHeight)))
  return rooms.filter((room, i) => room.label && !occupied.has(i)).slice(0, lightLimit - lights.length).map(({ label }) =>
    newLight(label.x / plan.imageWidth, label.y / plan.imageHeight))
}

export function placeLight(settings, index, x, y, mount = {}) {
  if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return settings
  const lights = settings.lights.slice()
  if (index === "add") {
    if (lights.length >= lightLimit) return settings
    lights.push({ ...newLight(x, y), ...mount })
  } else if (lights[index]) {
    if (lights[index].kind === "lamp") return settings
    lights[index] = { ...lights[index], ...mount, x, y }
  } else return settings
  return { ...settings, lights, enabled: index === "add" || settings.enabled }
}

export function readLighting({ mode, direction, enabled, lights }, plan) {
  if (!modes.includes(mode) || !Number.isInteger(direction) || direction < 0 || direction > 360 ||
      typeof enabled !== "boolean" || !Array.isArray(lights) || lights.length > lightLimit) {
    throw new Error("Invalid lighting.")
  }
  const linked = new Set()
  return { mode, direction, enabled, lights: lights.map(({ x, y, tone, brightness, on, kind, item, wall, t, side }) => {
    if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
        typeof tone !== "string" || !Object.hasOwn(tones, tone) || typeof on !== "boolean" ||
        !Number.isInteger(brightness) || brightness < 1 || brightness > 150) throw new Error("Invalid light.")
    const base = { x, y, tone, brightness, on }
    if (kind === undefined || kind === "ceiling") return base
    if (kind === "chandelier") return { ...base, kind }
    if (kind === "lamp" && Number.isInteger(item) && hasLamp(plan?.furniture[item]) && !linked.has(item)) {
      linked.add(item)
      return { ...base, kind, item, x: plan.furniture[item].x, y: plan.furniture[item].y }
    }
    if (wallLight(kind) && Number.isInteger(wall) && plan?.walls[wall] &&
        Number.isFinite(t) && t >= 0 && t <= 1 && (side === 1 || side === -1)) return { ...base, kind, wall, t, side }
    throw new Error("Invalid light mount.")
  }) }
}
