// Component dimensions use 1,000 units along the long side of the drawing.
// The same parts provide both the overhead symbols and instanced 3D boxes.
const oak = "#bd8253", dark = "#594333", linen = "#fff5df"
const part = (x, z, bottom, width, depth, height, color) =>
  ({ x, z, bottom, width, depth, height, color })

function legs(width, depth, height, inset = 5, weight = 5) {
  return [-1, 1].flatMap(x => [-1, 1].map(z =>
    part(x * (width / 2 - inset), z * (depth / 2 - inset), 0, weight, weight, height, dark)))
}

function couch(count) {
  const w = 54 * count + 20
  return [
    ...legs(w, 78, 6, 9),
    part(0, 0, 6, w, 78, 10),
    part(0, -33, 16, w, 12, 32),
    ...[-1, 1].map(x => part(x * (w / 2 - 5), 4, 16, 10, 70, 16)),
    ...Array.from({ length: count }, (_, i) => {
      const x = 54 * (i - (count - 1) / 2)
      return [part(x, 11, 16, 52, 54, 8), part(x, -21, 16, 52, 12, 27)]
    }).flat(),
  ]
}

function table(w, d, h) {
  return [...legs(w, d, h - 5, 7), part(0, 0, h - 5, w, d, 5)]
}

function design(label, color, parts) {
  const width = Math.max(...parts.map(p => 2 * Math.abs(p.x) + p.width))
  const depth = Math.max(...parts.map(p => 2 * Math.abs(p.z) + p.depth))
  return { label, color, parts, width, depth }
}

export const catalog = {
  sofa: design("Sofa", "#79ad99", couch(3)),
  armchair: design("Armchair", "#d99267", couch(1)),
  table: design("Dining table", "#d7a46c", table(136, 76, 38)),
  chair: design("Chair", "#e4be80", [
    ...legs(46, 48, 20), part(0, 0, 20, 46, 48, 5), part(0, -21, 25, 46, 6, 22),
  ]),
  bed: design("Double bed", "#799ac4", [
    part(0, 0, 0, 145, 186, 13, oak), part(0, -89, 13, 145, 8, 30, dark),
    part(0, 3, 13, 138, 174, 10, linen), part(0, 23, 23, 141, 136, 5),
    part(0, -38, 28, 141, 13, 2, linen),
    ...[-1, 1].map(x => part(34 * x, -65, 23, 58, 28, 6, "#fffcf7")),
  ]),
  cabinet: design("Cabinet", "#ac8969", [
    part(0, 0, 0, 108, 46, 62), part(0, 0, 62, 110, 48, 4),
    ...[-1, 1].map(x => part(27 * x, 24, 3, 52, 3, 57, oak)),
    ...[-1, 1].map(x => part(6 * x, 27, 31, 3, 3, 12, dark)),
  ]),
  desk: design("Desk", "#cfad88", [
    ...table(114, 57, 37), part(0, -10, 37, 22, 11, 2, dark), part(0, -10, 39, 4, 4, 8, dark),
    part(0, -11, 45, 48, 4, 27, "#343942"), part(0, 9, 37, 32, 10, 1.5, linen),
  ]),
  coffee: design("Coffee table", "#e1ba86", table(85, 46, 22)),
}

export const itemLimit = 150
export const angleOf = item => item.rotation * Math.PI / 180

export function itemScale(plan, item) {
  const { imageWidth: w, imageHeight: h } = plan
  const { width, depth } = catalog[item.kind]
  // Reserve space for all rotations, including very narrow drawings.
  const unit = Math.min(Math.max(w, h) / 1000, Math.min(w, h) / (2 * Math.hypot(width, depth)))
  return unit * item.scale / 100
}

export function placeItem(plan, item, point) {
  const { width, depth } = catalog[item.kind]
  const scale = itemScale(plan, item)
  const sin = Math.abs(Math.sin(angleOf(item))), cos = Math.abs(Math.cos(angleOf(item)))
  const dx = (cos * width + sin * depth) * scale / (2 * plan.imageWidth)
  const dy = (sin * width + cos * depth) * scale / (2 * plan.imageHeight)
  return { ...item, x: Math.max(dx, Math.min(1 - dx, point.x)), y: Math.max(dy, Math.min(1 - dy, point.y)) }
}

export function newItem(kind) {
  return { kind, scale: 100, rotation: 0, color: catalog[kind].color }
}

export function readFurniture(items, plan) {
  if (!Array.isArray(items) || items.length > itemLimit) throw new Error("Invalid furniture list.")
  return items.map(({ kind, color, scale, rotation, x, y }) => {
    if (typeof kind !== "string" || !Object.hasOwn(catalog, kind) ||
        typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color) ||
        !Number.isInteger(rotation) || rotation < 0 || rotation >= 360 ||
        !Number.isInteger(scale) || scale < 25 || scale > 200 ||
        ![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error("Invalid item.")
    return placeItem(plan, { kind, color, scale, rotation }, { x, y })
  })
}

export function furnitureBoxes(items, plan) {
  const unit = 500 / Math.max(plan.imageWidth, plan.imageHeight)
  return items.flatMap((item, itemIndex) => {
    const a = angleOf(item), c = Math.cos(a), s = Math.sin(a)
    const scale = itemScale(plan, item) * unit
    return catalog[item.kind].parts.map(p => ({
      itemIndex, color: p.color ?? item.color, angle: -a,
      x: item.x * plan.imageWidth * unit + (p.x * c - p.z * s) * scale,
      z: item.y * plan.imageHeight * unit + (p.x * s + p.z * c) * scale,
      y: (p.bottom + p.height / 2) * scale,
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
