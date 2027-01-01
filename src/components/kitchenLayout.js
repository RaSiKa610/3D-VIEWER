import { angleOf, catalog, itemCategory, itemDimensions, itemLimit, itemScale, newItem, placeItem } from "./furniture.js"
import { wallOpenings } from "./wallOpenings.js"
import { typicalWallHeight } from "./planGeometry.js"
import { bathLayouts } from "./bathroom.js"
import { bedroomSets, livingSets } from "./interiors.js"
import { mountedKind, placeDecor } from "./decor.js"

// A layout is a placement template only. Store ordinary, independently
// editable items in one history entry so undo removes the entire run.
const row = [
  ["fridge", 20, 15], ["counter", 60, 15, 0, "microwave"], ["sink", 100, 15],
  ["drawers", 140, 15, 0, "cabinet"], ["stove", 180, 15, 0, "hood"],
]
const right = [["corner", 215, 15], ["counter", 215, 50, 90, "cabinet"], ["drawers", 215, 90, 90]]
export const layouts = {
  straight: { label: "Straight", width: 200, depth: 30, pieces: row },
  elbow: { label: "L-shaped", width: 230, depth: 110, pieces: [...row, ...right] },
  wrap: { label: "U-shaped", width: 220, depth: 110, pieces: [
    ["corner", 15, 15], ["drawers", 15, 50, 270], ["fridge", 15, 90, 270],
    ...[...row.slice(1), ...right].map(([kind, x, ...rest]) => [kind, x - 10, ...rest]),
  ] },
  island: { label: "With island", width: 200, depth: 135, pieces: [...row, ["island", 100, 112.5, 180]] },
}

export const roomLayouts = { kitchen: layouts, bathroom: bathLayouts, bedroom: bedroomSets, living: livingSets }
export const allLayouts = { ...layouts, ...bathLayouts, ...bedroomSets, ...livingSets }

export function moduleScale(plan, walls, calibration) {
  const size = Math.max(plan.imageWidth, plan.imageHeight)
  const percent = calibration ? 2000 / (size * calibration.metersPerPixel) : typicalWallHeight(walls) / 0.65
  return Math.min(200, Math.max(25, percent))
}

export function kitchenTool(kind, scale, layout) {
  return layout ? { layout, rotation: 0, scale } : { ...newItem(kind), scale }
}

function rect(x, y, w, h, a = 0) {
  const c = Math.cos(a), s = Math.sin(a)
  const dx = (w * Math.abs(c) + h * Math.abs(s)) / 2
  const dy = (h * Math.abs(c) + w * Math.abs(s)) / 2
  return { x, y, w, h, c, s, left: x - dx, right: x + dx, top: y - dy, bottom: y + dy }
}
export function bounds(item, plan) {
  const { width, depth } = itemDimensions(item)
  const unit = itemScale(plan, item)
  return rect(item.x * plan.imageWidth, item.y * plan.imageHeight, width * unit, depth * unit, angleOf(item))
}

// Separating axes for rotated cabinets, including walls drawn on a diagonal.
function overlaps(a, b) {
  const tolerance = 1e-6
  if (a.right <= b.left + tolerance || b.right <= a.left + tolerance ||
    b.bottom <= a.top + tolerance || a.bottom <= b.top + tolerance) return false
  const dx = b.x - a.x, dy = b.y - a.y
  const c = Math.abs(a.c*b.c + a.s*b.s), s = Math.abs(a.s*b.c - a.c*b.s)
  function separated(p, q) {
    return 2 * Math.abs(dx*p.c + dy*p.s) >= p.w + q.w*c + q.h*s - tolerance ||
      2 * Math.abs(dy*p.c - dx*p.s) >= p.h + q.h*c + q.w*s - tolerance
  }
  return !separated(a,b) && !separated(b,a)
}

function obstacles(plan, walls, items, skip, flights) {
  const { imageWidth: w, imageHeight: h } = plan
  const blocks = []
  for (const wall of walls) {
    const x = wall.x1*w, y = wall.y1*h, dx = wall.x2*w-x, dy = wall.y2*h-y
    const length = Math.hypot(dx,dy), angle = Math.atan2(dy,dx)
    const thickness = wall.thickness * Math.max(w,h)
    blocks.push({ ...rect(x+dx/2, y+dy/2, length, thickness, angle), wall: true })
    for (const opening of wallOpenings(wall)) {
      if (opening.kind !== "door") continue
      blocks.push({ ...rect(x+opening.center*dx, y+opening.center*dy, opening.width*length,
        thickness+opening.width*length, angle), door: true })
    }
  }
  items.forEach((item,i) => {
    if (i !== skip && !item.anchor) blocks.push({ ...bounds(item,plan), furniture: true, rug: item.kind === "rug",
      neighbor: item.kind !== "rug" && itemCategory(item.kind) !== "furniture" })
  })
  for (const f of flights) blocks.push(rect(f.x/f.unit, f.z/f.unit, 2*f.halfX/f.unit, 2*f.halfZ/f.unit))
  return blocks
}

function align(a, blocks, tolerance) {
  let x = Infinity, y = Infinity
  const nearX = v => { if (Math.abs(v) < Math.abs(x)) x = v }
  const nearY = v => { if (Math.abs(v) < Math.abs(y)) y = v }
  for (const b of blocks) {
    if ((!b.wall && !b.neighbor) || Math.abs(b.c*b.s) > 1e-6) continue
    if (a.right < b.left-tolerance || a.left > b.right+tolerance ||
        a.bottom < b.top-tolerance || a.top > b.bottom+tolerance) continue
    if (!b.wall || b.right-b.left < b.bottom-b.top) {
      nearX(b.left-a.right)
      nearX(b.right-a.left)
    }
    if (!b.wall || b.right-b.left >= b.bottom-b.top) {
      nearY(b.top-a.bottom)
      nearY(b.bottom-a.top)
    }
    if (b.neighbor) {
      nearX(b.left-a.left)
      nearX(b.right-a.right)
      nearY(b.top-a.top)
      nearY(b.bottom-a.bottom)
    }
  }
  return [Math.abs(x) <= tolerance ? x : 0, Math.abs(y) <= tolerance ? y : 0]
}

export function placement(tool, point, { plan, walls, items, flights = [], tolerance = 0 }, skip = -1) {
  const layout = tool.preset ?? allLayouts[tool.layout]
  if (!layout && mountedKind(tool.kind)) {
    if (skip < 0 && items.length >= itemLimit) return { pieces:[],error:"Furniture limit reached." }
    const piece = placeDecor(tool,point,plan,walls)
    if (!piece) return { pieces:[],error:tool.kind === "curtains" ? "Tap beside a window." : "Choose a clear wall or reduce the size." }
    const b = bounds(piece,plan)
    const occupied = items.some((other,i) => i !== skip && other.anchor && overlaps(b,bounds(other,plan)))
    return { pieces:[piece],snapped:true,error:occupied ? "Choose a free section of wall." : undefined }
  }
  if (!layout && itemCategory(tool.kind) === "furniture") return { pieces: [placeItem(plan,tool,point)] }
  const { imageWidth: w, imageHeight: h } = plan
  const size = Math.max(w,h), unit = size * tool.scale / 100000
  const box = layout ? rect(point.x*w, point.y*h, layout.width*unit, layout.depth*unit, angleOf(tool))
    : bounds({ ...tool, ...point }, plan)
  const blocks = obstacles(plan, walls, items, skip, flights)
  const targets = tool.kind === "rug" ? blocks.filter(b => b.wall) : blocks
  const [dx,dy] = tolerance && tool.rotation % 90 === 0 ? align(box, targets, tolerance) : [0,0]
  const x = box.x + Math.max(-box.left, Math.min(w-box.right,dx))
  const y = box.y + Math.max(-box.top, Math.min(h-box.bottom,dy))
  function transform(item, u, v) {
    const a = (u-layout.width/2)*unit, b = (v-layout.depth/2)*unit
    return { ...item, rotation: (tool.rotation+item.rotation)%360,
      x: (x + a*box.c - b*box.s)/w, y: (y + a*box.s + b*box.c)/h }
  }
  let pieces
  if (tool.preset) {
    pieces = layout.pieces.map(item => transform({
      ...item, scale: Math.min(200, Math.max(25, item.scale * tool.scale / 100)),
    }, item.x, item.y))
  } else if (layout) {
    pieces = layout.pieces.map(([kind,u,v,rotation = 0,upper = "none"]) =>
      transform({ ...newItem(kind), ...(catalog[kind].kitchen ? { upper } : {}), scale: tool.scale, rotation }, u, v))
  } else pieces = [{ ...tool, x: x/w, y: y/h }]
  let error
  if (items.length + pieces.length - Number(skip >= 0) > itemLimit) error = "Furniture limit reached."
  for (const p of pieces) {
    if (error) break
    const b = bounds(p,plan)
    if (b.left < -1e-6 || b.right > w+1e-6 || b.top < -1e-6 || b.bottom > h+1e-6 ||
        (tool.layout && itemScale(plan,p) < unit - 1e-6)) error = "Layout too large. Reduce the size."
    else {
      // Rugs can lie under furniture, but never cross walls, stairs or another rug.
      const hit = blocks.find(other => (!other.furniture || other.rug === (p.kind === "rug")) && overlaps(b,other))
      if (hit) error = hit.door ? "Leave the doorway clear." : hit.wall ? "Move clear of the wall." : "Choose an empty spot."
    }
  }
  return { pieces, error, snapped: !!(dx || dy) }
}
