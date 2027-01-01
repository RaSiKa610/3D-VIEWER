import { kitchen, kitchenOptions, moduleParts } from "./kitchen.js"
import { bathroom, bathOptions, bathParts } from "./bathroom.js"
import { interiors, interiorOptions, interiorParts } from "./interiors.js"
import { decor, decorOptions, decorParts, fitDecor } from "./decor.js"

// Dimensions are relative to a 1,000-unit drawing. All profiles stay inside
// the same footprint used by the SVG editor and previously saved layouts.
const walnut = "#764831", linen = "#fff4df", ink = "#282833", brass = "#e5b067"
const sides = [-1, 1]
const part = (x, z, bottom, width, depth, height, shape, color, shade = 1) =>
  ({ x, z, bottom, width, depth, height, shape, color, shade })

function legs(width, depth, height, inset = 5, weight = 5) {
  return sides.flatMap(x => sides.map(z =>
    part(x * (width / 2 - inset), z * (depth / 2 - inset), 0, weight, weight, height, "leg", walnut)))
}

function couch(count) {
  const w = 54 * count + 20
  return [
    ...legs(w, 78, 6, 9, 6),
    part(0, 0, 5, w - 6, 74, 4, "wood", walnut),
    part(0, 0, 8, w, 78, 10, "pad", null, 0.68),
    part(0, -33, 12, w, 12, 33, "pad", null, 0.77),
    ...sides.map(x => part(x * (w / 2 - 5), 4, 13, 10, 70, 22, "pad")),
    ...Array.from({ length: count }, (_, i) => {
      const x = 54 * (i - (count - 1) / 2)
      return [part(x, 10, 16, 53.6, 57, 10, "cushion"),
        part(x, -20, 19, 53.6, 21, 31, "back", null, 1.1),
        ...sides.map(side => part(x + side * 11, -10.9, 34, 2.7, 1.4, 2.7, "back", null, 0.55))]
    }).flat(),
    ...(count === 1 ? [-1] : sides).map(x =>
      part(x * (w / 2 - 24), -6, 24, 26, 15, 24, "back", x < 0 ? linen : "#cb8053")),
  ]
}

function table(w, d, h) {
  return [...legs(w, d, h - 4, 9, 6),
    part(0, 0, h - 9, w - 15, d - 15, 6, "wood", walnut),
    part(0, 0, h - 4, w, d, 4, "wood")]
}

function design(label, color, parts) {
  const width = Math.max(...parts.map(p => 2 * Math.abs(p.x) + p.width))
  const depth = Math.max(...parts.map(p => 2 * Math.abs(p.z) + p.depth))
  const height = Math.max(...parts.map(p => p.bottom + p.height))
  return { label, color, parts, width, depth, height }
}

export const catalog = {
  ...decor,
  ...interiors,
  ...bathroom,
  ...kitchen,
  sofa: design("Sofa", "#79ad99", couch(3)),
  armchair: design("Armchair", "#d99267", couch(1)),
  table: design("Dining table", "#d7a46c", table(136, 76, 38)),
  chair: design("Chair", "#e4be80", [
    ...legs(46, 48, 20, 6, 4),
    part(0, 0, 18, 45, 46, 4, "wood", walnut),
    ...sides.map(x => part(x * 17, -21.9, 20, 3, 3, 20, "leg", walnut)),
    part(0, 2, 21, 46, 44, 5, "cushion"),
    part(0, -21, 34, 46, 6, 14, "bow"),
  ]),
  bed: design("Double bed", "#799ac4", [
    ...legs(145, 186, 7, 10, 7),
    part(0, 0, 5, 145, 186, 9, "wood", walnut),
    part(0, -89, 7, 145, 8, 44, "wood", walnut),
    ...sides.map(x => part(x * 35, -83, 20, 69, 8, 29, "pad", "#c9ae93")),
    part(0, 5, 13, 138, 174, 11, "pad", linen),
    part(0, 23, 20, 144, 139, 9, "pad"),
    part(0, -36, 27, 143, 20, 5, "cushion", linen),
    part(0, 57, 27, 144, 41, 5, "pad", null, 0.58),
    ...[44, 70].map(z => part(0, z, 31.8, 134, 1.5, 0.5, "pad", linen)),
    ...sides.map(x => part(x * 33, -63, 23, 62, 33, 11, "cushion", "#fffaf1")),
  ]),
  cabinet: design("Cabinet", "#ac8969", [
    ...legs(108, 46, 8, 7, 6),
    part(0, 0, 7, 108, 46, 55, "wood", walnut),
    part(0, 0, 62, 110, 48, 4, "wood"),
    ...sides.flatMap(x => [
      part(26.5 * x, 24, 9, 52, 3, 51, "wood"),
      part(26.5 * x, 25.6, 13, 44, 0.8, 43, "wood", null, 0.78),
      part(6 * x, 27, 30, 2, 3, 13, "metal", brass),
    ]),
  ]),
  desk: design("Desk", "#cfad88", [
    ...table(114, 57, 37),
    part(0, -12, 37, 22, 11, 2, "metal", ink),
    part(0, -12, 39, 4, 4, 10, "metal", ink),
    part(0, -11, 46, 48, 3, 27, "metal", ink),
    part(0, -9.4, 48, 45, 0.5, 23, "metal", "#496582"),
    part(0, 10, 37, 32, 10, 1.5, "metal", linen),
    ...[7, 10, 13].map(z => part(0, z, 38.4, 29, 1.4, 0.4, "metal", "#8f928f")),
    part(24, 10, 37, 6, 9, 3, "cushion", linen),
  ]),
  coffee: design("Coffee table", "#e1ba86", [
    ...legs(85, 46, 19, 13, 4),
    part(0, 0, 5, 74, 34, 2, "oval", walnut),
    part(0, 0, 18, 85, 46, 4, "oval"),
    part(-13, 0, 22, 19, 24, 2, "metal", ink),
    part(-12, 1, 24, 17, 22, 1.5, "metal", linen),
  ]),
}

export const itemLimit = 150
export const angleOf = item => item.fit?.angle ?? item.rotation * Math.PI / 180

export function itemDimensions(item) {
  const design = catalog[item.kind]
  if (item.fit) return { ...design, ...item.fit }
  if (!design.kitchen) return design
  return { ...design, width: design.width * (item.span ?? 100) / 100,
    height: item.upper && item.upper !== "none" ? 110 : design.height }
}

export function itemParts(item) {
  if (catalog[item.kind].category === "decor") return decorParts(item)
  if (catalog[item.kind].category) return interiorParts(item)
  if (catalog[item.kind].bathroom) return bathParts(item)
  return catalog[item.kind].kitchen ? moduleParts(item) : catalog[item.kind].parts
}

export function itemCategory(kind) {
  const design = catalog[kind]
  return design.category ?? (design.bathroom ? "bathroom" : design.kitchen ? "kitchen" : "furniture")
}

export function itemScale(plan, item) {
  const { imageWidth: w, imageHeight: h } = plan
  const { width, depth } = itemDimensions(item)
  if (item.fit) return Math.max(w,h)*item.scale/100000
  // Reserve space for all rotations, including very narrow drawings.
  const unit = Math.min(Math.max(w, h) / 1000, Math.min(w, h) / (2 * Math.hypot(width, depth)))
  return unit * item.scale / 100
}

export function placeItem(plan, item, point) {
  const { width, depth } = itemDimensions(item)
  const scale = itemScale(plan, item)
  const sin = Math.abs(Math.sin(angleOf(item))), cos = Math.abs(Math.cos(angleOf(item)))
  const dx = (cos * width + sin * depth) * scale / (2 * plan.imageWidth)
  const dy = (sin * width + cos * depth) * scale / (2 * plan.imageHeight)
  return { ...item, x: Math.max(dx, Math.min(1 - dx, point.x)), y: Math.max(dy, Math.min(1 - dy, point.y)) }
}

export function newItem(kind) {
  const design = catalog[kind]
  const extra = design.category === "decor" ? decorOptions(kind) : design.category ? interiorOptions({}) : design.bathroom ? bathOptions({}) :
    design.kitchen ? kitchenOptions(design, { upper: kind === "stove" ? "hood" : "none" }) : {}
  return { kind, scale: 100, rotation: 0, color: design.color, ...extra }
}

export function readFurniture(items, plan, precise = false) {
  if (!Array.isArray(items) || items.length > itemLimit) throw new Error("Invalid furniture list.")
  return items.map(({ kind, color, scale, rotation, x, y, ...options }) => {
    if (typeof kind !== "string" || !Object.hasOwn(catalog, kind) ||
        typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color) ||
        !Number.isInteger(rotation) || rotation < 0 || rotation >= 360 ||
        !(precise ? Number.isFinite(scale) : Number.isInteger(scale)) || scale < 25 || scale > 200 ||
        ![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error("Invalid item.")
    if (catalog[kind].category === "decor") {
      const item = { kind,color,scale,rotation,x,y,...decorOptions(kind,options) }
      if (!catalog[kind].mount) return placeItem(plan,item,item)
      const fitted = fitDecor(item,plan,plan.walls ?? [],options.anchor)
      if (!fitted) throw new Error("Invalid wall decoration.")
      return fitted
    }
    const extra = catalog[kind].category ? interiorOptions(options) : catalog[kind].bathroom ? bathOptions(options) :
      catalog[kind].kitchen ? kitchenOptions(catalog[kind], options) : {}
    return placeItem(plan, { kind, color, scale, rotation, ...extra }, { x, y })
  })
}

export function furnitureBoxes(items, plan) {
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  return items.flatMap((item, itemIndex) => {
    const a = angleOf(item), c = Math.cos(a), s = Math.sin(a)
    const scale = itemScale(plan, item) * unit
    return itemParts(item).map(p => ({
      itemIndex, shape: p.shape, shade: p.shade, color: p.color ?? item.color, angle: -a,
      x: item.x * plan.imageWidth * unit + (p.x * c - p.z * s) * scale,
      z: item.y * plan.imageHeight * unit + (p.x * s + p.z * c) * scale,
      y: ((item.fit?.lift ?? 0) + p.bottom + p.height / 2) * scale, tilt: p.tilt ?? 0,
      length: p.width * scale, thickness: p.depth * scale, height: p.height * scale,
    }))
  })
}

export const sampleFurniture = [
  ["sofa", 0.31, 0.22], ["coffee", 0.31, 0.37], ["armchair", 0.46, 0.36, 90],
  ["table", 0.32, 0.655], ["chair", 0.28, 0.55], ["chair", 0.36, 0.55],
  ["chair", 0.28, 0.76, 180], ["chair", 0.36, 0.76, 180],
  ["bed", 0.742, 0.302], ["cabinet", 0.70, 0.483, 180],
  ["desk", 0.834, 0.71, 90], ["chair", 0.764, 0.71, 270],
].map(([kind, x, y, rotation = 0]) => ({ ...newItem(kind), x, y, rotation }))
