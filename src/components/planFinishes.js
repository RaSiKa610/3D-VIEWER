export const finishes = {
  solid:    { name: "Solid",    color: "#d8d4ca", roughness: 0.82, repeat: 1 },
  plaster:  { name: "Plaster",  color: "#e4d5bf", roughness: 0.94, repeat: 40 },
  brick:    { name: "Brick",    color: "#d28366", roughness: 0.91, repeat: 44 },
  wood:     { name: "Oak",      color: "#dfae7d", roughness: 0.53, repeat: 90 },
  tile:     { name: "Tile",     color: "#91b6b5", roughness: 0.34, repeat: 68 },
  marble:   { name: "Marble",   color: "#e7e6e2", roughness: 0.28, repeat: 108 },
  concrete: { name: "Concrete", color: "#adb2b4", roughness: 0.92, repeat: 80 },
  terrazzo: { name: "Terrazzo", color: "#e6cab6", roughness: 0.5, repeat: 45 },
  carpet:   { name: "Carpet",   color: "#96a1b4", roughness: 1, repeat: 22 },
}

export const originalWall = { kind: "solid", color: "#ff7942", size: 100 }
export const originalFloor = { kind: "solid", color: "#45464a", size: 100 }
export const plainPlan = { walls: null, floor: null, rooms: [] }
export const roomLimit = 100

export function preset(kind) {
  return { kind, color: finishes[kind].color, size: 100 }
}

export function readFinish(value) {
  const { kind, color, size } = value
  if (typeof kind !== "string" || !Object.hasOwn(finishes, kind) ||
      typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color) ||
      !Number.isInteger(size) || size < 25 || size > 250) throw new Error("Invalid surface finish.")
  return { kind, color, size }
}

export function readSurfaces({ walls, floor, rooms }) {
  if (!Array.isArray(rooms) || rooms.length > roomLimit) throw new Error("Invalid room list.")
  return {
    walls: walls === null ? null : readFinish(walls),
    floor: floor === null ? null : readFinish(floor),
    rooms: rooms.map(({ x, y, finish }) => {
      if (![x, y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error("Invalid room location.")
      return { x, y, finish: readFinish(finish) }
    }),
  }
}

// Room numbers change when wall edits reorder the detected areas. Keep an
// interior point instead and resolve it against the current room boundaries.
export function roomAt(rooms, x, y) {
  return rooms.findIndex(({ rings }) => {
    let inside = false
    for (const ring of rings) {
      let a = ring.at(-1)
      for (const b of ring) {
        if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside
        a = b
      }
    }
    return inside
  })
}

export function locateFinishes(rooms, surfaces, plan) {
  const byRoom = new Map()
  for (const point of surfaces.rooms) {
    const index = roomAt(rooms, point.x * plan.imageWidth, point.y * plan.imageHeight)
    if (index !== -1) byRoom.set(index, point.finish)
  }
  return byRoom
}

export function finishFor(target, walls, surfaces, byRoom) {
  const [type, index] = target.split(":")
  if (type === "walls" || type === "wall") return walls[index]?.finish ?? surfaces.walls ?? originalWall
  return byRoom.get(Number(index)) ?? surfaces.floor ?? originalFloor
}

function withoutFinish(wall) {
  if (!wall.finish) return wall
  const copy = { ...wall }
  delete copy.finish
  return copy
}

export function paint(target, finish, { walls, surfaces, rooms, plan }, replaceAll = false) {
  const [type, id] = target.split(":")
  const index = Number(id)
  if (type === "wall") {
    return { walls: walls.map((wall, i) => i !== index ? wall : finish ? { ...wall, finish } : withoutFinish(wall)) }
  }
  if (type === "room") {
    const points = surfaces.rooms.filter(p => roomAt(rooms, p.x * plan.imageWidth, p.y * plan.imageHeight) !== index)
    if (finish) {
      const label = rooms[index]?.label
      if (!label || points.length >= roomLimit) return null
      points.push({ x: label.x / plan.imageWidth, y: label.y / plan.imageHeight, finish })
    }
    return { surfaces: { ...surfaces, rooms: points } }
  }
  if (type === "walls") return {
    walls: replaceAll ? walls.map(withoutFinish) : walls,
    surfaces: { ...surfaces, walls: finish },
  }
  return { surfaces: { ...surfaces, floor: finish, rooms: replaceAll ? [] : surfaces.rooms } }
}
