import { readOptions } from "./openingOptions.js"

// Positions run along the wall from its first endpoint. Retain the legacy
// representation for walls with just one opening, including in saved files.
const spacing = 0.02
const epsilon = 1e-9
export const openingLimit = 2000
export const wallOpenings = wall => wall?.openings ?? (wall?.opening ? [wall.opening] : [])
export const leftEdge = o => o.center - o.width / 2
export const rightEdge = o => o.center + o.width / 2

export function withOpenings(wall, list) {
  const result = { ...wall }
  delete result.opening
  delete result.openings
  if (list.length === 1) result.opening = list[0]
  if (list.length > 1) result.openings = list
  return result
}

export function readOpenings({ opening, openings }, version) {
  if (openings !== undefined && (version < 5 || opening !== undefined || !Array.isArray(openings) ||
      openings.length < 2 || openings.length > 14)) throw new Error("Invalid opening list.")
  const list = wallOpenings({ opening, openings }).map(({ kind, center, width, details }) => {
    if (!["door", "window"].includes(kind) || !Number.isFinite(width) || width < 0.05 || width > 0.9 ||
        !Number.isFinite(center) || center < width / 2 - epsilon || center > 1 - width / 2 + epsilon) {
      throw new Error("Invalid wall opening.")
    }
    const item = { kind, center, width }
    if (details !== undefined) item.details = readOptions(kind, details)
    return item
  })
  list.sort((a, b) => a.center - b.center)
  for (let i = 1; i < list.length; i++) {
    if (leftEdge(list[i]) < rightEdge(list[i - 1]) + spacing - epsilon) throw new Error("Openings too close.")
  }
  return list
}

function span(before, after) {
  const left = before ? rightEdge(before) + spacing : 0
  const right = after ? leftEdge(after) - spacing : 1
  return { left, right, width: right - left }
}

export function openingSpace(list, slot) {
  return span(list[slot - 1], list[slot + 1])
}

export function largestGap(list) {
  let best = null
  for (let slot = 0; slot <= list.length; slot++) {
    const space = span(list[slot - 1], list[slot])
    if (space.width >= 0.05 - epsilon && (!best || space.width > best.width + epsilon)) {
      best = { ...space, slot }
    }
  }
  return best
}

export function insertOpening(list, kind, desired) {
  const gap = largestGap(list)
  if (!gap) return null
  // Leave some room to reposition a newly placed window even in a short gap.
  const width = Math.max(5, Math.floor(100 * Math.min(desired, gap.width * 0.8) + epsilon)) / 100
  const entry = { kind, width, center: (gap.left + gap.right) / 2 }
  const next = list.slice()
  next.splice(gap.slot, 0, entry)
  return { list: next, slot: gap.slot }
}

export function fitOpening(opening, space) {
  const width = Math.max(0.05, Math.min(0.9, opening.width, space.width))
  const center = Math.max(space.left + width / 2, Math.min(opening.center, space.right - width / 2))
  return { ...opening, width, center }
}

export function moveOpening(wall, slot, from, to, plan) {
  const dx = (wall.x2 - wall.x1) * plan.imageWidth, dy = (wall.y2 - wall.y1) * plan.imageHeight
  const projection = (to.x - from.x) * plan.imageWidth * dx + (to.y - from.y) * plan.imageHeight * dy
  const list = wallOpenings(wall).slice()
  const opening = list[slot]
  list[slot] = fitOpening({ ...opening, center: opening.center + projection / (dx * dx + dy * dy) }, openingSpace(list, slot))
  return withOpenings(wall, list)
}

// Alternating solid lengths and gaps, in fractions of the full wall.
export function wallDashes(list) {
  if (!list.length) return undefined
  const lengths = []
  let at = 0
  for (const o of list) {
    lengths.push(Math.max(0, leftEdge(o) - at), o.width)
    at = rightEdge(o)
  }
  return [...lengths, 1, 0].join(" ")
}
