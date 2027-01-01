import { roomAt } from "./planFinishes.js"
import { kitchen } from "./kitchen.js"
import { bathroom } from "./bathroom.js"
import { dimension } from "./planMeasurements.js"

export const nameLength = 40
const validCoordinate = n => Number.isFinite(n) && n >= 0 && n <= 1

export function readRoomNames(points) {
  if (!Array.isArray(points) || points.length > 500) throw new Error("Invalid room names")
  return points.map(({ x, y, name }) => {
    if (!validCoordinate(x) || !validCoordinate(y) || typeof name !== "string" ||
        !name.trim() || name.length > nameLength || /[\p{Cc}]/u.test(name)) throw new Error("Invalid room name")
    return { x, y, name: name.trim() }
  })
}

function suggestion(kinds, index) {
  for (const kind of kinds) if (Object.hasOwn(bathroom, kind) && !["towels","linen"].includes(kind)) return "Bathroom"
  for (const kind of kinds) if (Object.hasOwn(kitchen, kind)) return "Kitchen"
  if (kinds.has("bed") || kinds.has("queen") || kinds.has("single")) return "Bedroom"
  if (kinds.has("sofa") || kinds.has("lounge") || kinds.has("media")) return "Living Room"
  if (kinds.has("desk")) return "Office"
  if (kinds.has("table")) return "Dining Room"
  return "Room " + (index + 1)
}

// Rooms are sorted by area, so persist a point inside each named room.
// A wall edit can reorder rooms without swapping their names.
export function roomLabels(rooms, furniture, names, plan, scale) {
  const { imageWidth, imageHeight } = plan
  const locate = p => roomAt(rooms, p.x * imageWidth, p.y * imageHeight)
  const kinds = rooms.map(() => new Set())
  for (const item of furniture) kinds[locate(item)]?.add(item.kind)
  const pins = rooms.map(() => [])
  for (const pin of names) pins[locate(pin)]?.push(pin)
  const counts = new Map()
  return rooms.map(({ label, area, rings }, i) => {
    const base = suggestion(kinds[i], i)
    const count = (counts.get(base) ?? 0) + 1
    counts.set(base, count)
    const auto = count > 1 ? base + " " + count : base
    const xs = rings[0].map(p => p.x), ys = rings[0].map(p => p.y)
    const span = values => dimension(Math.max(...values) - Math.min(...values), scale)
    const size = span(xs) + " × " + span(ys)
    return { label, auto, name: pins[i].at(-1)?.name ?? auto, pins: pins[i], size,
      area: scale ? dimension(area, scale, 2) : Math.round(area) + " px²" }
  })
}

export function renameRoom(names, row, plan, value) {
  const remaining = names.filter(pin => !row.pins.includes(pin))
  const name = value.trim()
  if (!name) return remaining
  return [...remaining, { x: row.label.x / plan.imageWidth, y: row.label.y / plan.imageHeight, name }]
}

// Keep tags a readable screen size at any zoom. Give the selected room
// priority, and use small numbered markers when there isn't room for text.
export function positionRoomTags(host, project) {
  if (!host) return
  const w = host.clientWidth, h = host.clientHeight
  const occupied = []
  for (const tag of host.children) {
    const point = project(Number(tag.dataset.x), Number(tag.dataset.y))
    let box
    if (point) {
      const { x, y } = point
      for (const [dx, dy] of [[65, 24], [15, 15]]) {
        if (x < dx || x > w - dx || y < dy || y > h - dy ||
            occupied.some(b => Math.abs(b.x - x) < dx + b.dx && Math.abs(b.y - y) < dy + b.dy)) continue
        box = { x, y, dx, dy }
        occupied.push(box)
        tag.classList.toggle("compact", dx === 15)
        tag.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px) translate(-50%, -50%)"
        break
      }
    }
    tag.hidden = !box
  }
}
