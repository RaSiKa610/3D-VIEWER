import { roomAt } from "./planFinishes.js"

export const lightLimit = 6
export const defaultLighting = { mode: "day", direction: 52, enabled: true, lights: [] }
export const tones = { warm: "#ffbc78", neutral: "#fff1da", cool: "#c7e4ff" }
export const modes = ["day", "dusk", "night"]

export function newLight(x, y) {
  return { x, y, tone: "warm", brightness: 80, on: true }
}

// Use the interior label point rather than the centroid, which may fall
// outside an L-shaped room. Room detection orders rooms by area.
export function roomLights(rooms, plan, lights = []) {
  const occupied = new Set(lights.map(light => roomAt(rooms, light.x * plan.imageWidth, light.y * plan.imageHeight)))
  return rooms.filter((room, i) => room.label && !occupied.has(i)).slice(0, lightLimit - lights.length).map(({ label }) =>
    newLight(label.x / plan.imageWidth, label.y / plan.imageHeight))
}

export function placeLight(settings, index, x, y) {
  if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return settings
  const lights = settings.lights.slice()
  if (index === "add") {
    if (lights.length >= lightLimit) return settings
    lights.push(newLight(x, y))
  } else if (lights[index]) {
    lights[index] = { ...lights[index], x, y }
  } else return settings
  return { ...settings, lights, enabled: index === "add" || settings.enabled }
}

export function readLighting({ mode, direction, enabled, lights }) {
  if (!modes.includes(mode) || !Number.isInteger(direction) || direction < 0 || direction > 360 ||
      typeof enabled !== "boolean" || !Array.isArray(lights) || lights.length > lightLimit) {
    throw new Error("Invalid lighting.")
  }
  return { mode, direction, enabled, lights: lights.map(({ x, y, tone, brightness, on }) => {
    if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
        typeof tone !== "string" || !Object.hasOwn(tones, tone) || typeof on !== "boolean" ||
        !Number.isInteger(brightness) || brightness < 1 || brightness > 150) throw new Error("Invalid light.")
    return { x, y, tone, brightness, on }
  }) }
}
