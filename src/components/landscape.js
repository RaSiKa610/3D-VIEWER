import { roomAt } from "./planFinishes.js"

export const grounds = { lawn: "#779952", meadow: "#9ba056", gravel: "#b8ad98", sand: "#d8bd8d" }
export const facades = {
  plaster: { kind: "plaster", color: "#efe4ce" },
  brick: { kind: "brick", color: "#be7659" },
  cedar: { kind: "wood", color: "#b68557" },
  stone: { kind: "concrete", color: "#9b9b93" },
  graphite: { kind: "plaster", color: "#414c51" },
}
export const plants = {
  tree: { label: "Tree", width: 58, depth: 58 },
  pine: { label: "Pine", width: 40, depth: 40 },
  hedge: { label: "Hedge", width: 68, depth: 18 },
  flowers: { label: "Flowers", width: 60, depth: 22 },
  path: { label: "Path", width: 40, depth: 80 },
  patio: { label: "Patio", width: 100, depth: 90 },
  fence: { label: "Fence", width: 80, depth: 6 },
  bench: { label: "Bench", width: 48, depth: 18 },
  pool: { label: "Pool", width: 114, depth: 70 },
}
export const yardLimit = 100
export const defaultYard = { facade: "original", ground: "lawn", items: [] }

// Centered building coordinates, independent of camera position or image resolution.
export function siteSize(plan) {
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  return { width: plan.imageWidth * unit + 260, depth: plan.imageHeight * unit + 260, unit }
}

export function yardItem(kind, x, z, size = 100, rotation = 0) {
  return { kind, x, z, size, rotation }
}

export function dimensions({ kind, size, rotation }) {
  const { width, depth } = plants[kind]
  const k = size / 100
  return rotation % 180 ? { width: depth * k, depth: width * k } : { width: width * k, depth: depth * k }
}

function withinSite(item, plan) {
  const site = siteSize(plan), box = dimensions(item)
  return Math.abs(item.x) * 2 + box.width <= site.width && Math.abs(item.z) * 2 + box.depth <= site.depth
}

export function readYard({ ground, facade, items }, plan) {
  const valid = (obj, key) => typeof key === "string" && Object.hasOwn(obj, key)
  if (!valid(grounds, ground) || !(facade === "original" || valid(facades, facade)) ||
      !Array.isArray(items) || items.length > yardLimit) throw new Error("Invalid site.")
  return { ground, facade, items: items.map(({ kind, x, z, size, rotation }) => {
    const item = yardItem(kind, x, z, size, rotation)
    if (!valid(plants, kind) || !Number.isFinite(x) || !Number.isFinite(z) ||
        !Number.isInteger(size) || size < 40 || size > 180 ||
        ![0,90,180,270].includes(rotation) || !withinSite(item, plan)) throw new Error("Invalid yard item.")
    return item
  }) }
}

// Test the whole rotated footprint against wall segments, including diagonals.
// Items may overlap each other deliberately, for example a bench on a patio.
export function placementIssue(item, plan, walls, rooms) {
  if (!withinSite(item, plan)) return "Keep the entire item within the plot."
  const { unit } = siteSize(plan)
  const { width, depth } = dimensions(item)
  const x = item.x + plan.imageWidth * unit / 2, z = item.z + plan.imageHeight * unit / 2
  const blocked = "Choose a spot outside the ground-floor walls."
  if (roomAt(rooms, x / unit, z / unit) >= 0) return blocked
  for (const wall of walls) {
    const ox = wall.x1 * plan.imageWidth * unit - x, oz = wall.y1 * plan.imageHeight * unit - z
    const dx = (wall.x2 - wall.x1) * plan.imageWidth * unit, dz = (wall.y2 - wall.y1) * plan.imageHeight * unit
    const halfW = width / 2 + wall.thickness * 250, halfD = depth / 2 + wall.thickness * 250
    if (Math.abs(ox + dx / 2) > halfW + Math.abs(dx) / 2 ||
        Math.abs(oz + dz / 2) > halfD + Math.abs(dz) / 2) continue
    if (Math.abs(ox * dz - oz * dx) <= halfW * Math.abs(dz) + halfD * Math.abs(dx)) return blocked
  }
  return ""
}

export const gardenSample = {
  facade: "plaster", ground: "lawn",
  items: [
    yardItem("path", -29, 180), yardItem("path", -29, 263),
    yardItem("flowers", 35, 158, 105), yardItem("flowers", 105, 158, 110),
    yardItem("flowers", -95, 158), yardItem("hedge", 175, 155, 90),
    yardItem("patio", -165, 213, 120), yardItem("bench", -166, 179, 120),
    yardItem("pool", 158, 237, 144),
    yardItem("tree", -281, 174, 136), yardItem("tree", -331, 39, 104),
    yardItem("tree", 290, -146, 151), yardItem("tree", -243, -205, 135),
    yardItem("pine", -325, -213, 156), yardItem("pine", 327, -86, 125),
    yardItem("pine", 280, 40, 105), yardItem("pine", 321, 67, 135),
    yardItem("tree", 320, 198, 99), yardItem("pine", -209, -239, 116),
    ...[-210,-70,70,210].map(x => yardItem("hedge", x, -264, 175)),
    ...[-160,-80,0,80,160].map(z => yardItem("fence", -365, z, 100, 90)),
    ...[-240,-160,-80,0,80,160,240].map(z => yardItem("fence", 365, z, 100, 90)),
    yardItem("hedge", -270, 269, 160), yardItem("hedge", -144, 269, 159),
    yardItem("flowers", 269, 234, 123, 90),
  ],
}
