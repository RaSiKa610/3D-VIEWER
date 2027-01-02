import { readTile, textureLimit } from "./floorTiles.js"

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
  herringbone: { name: "Parquet", color: "#d8a677", roughness: 0.48, repeat: 62, floorOnly:true },
  checker: { name: "Checkered", color: "#fffaf2", roughness: 0.32, repeat: 82, floorOnly:true },
  floral: { name: "Floral tile", color: "#ffffff", roughness: 0.4, repeat: 38, floorOnly:true },
  fan: { name: "Art Deco", color: "#ffffff", roughness: 0.7, repeat: 27, wallOnly:true },
  stripes: { name: "Stripes", color: "#a1b8ad", roughness: 0.88, repeat: 25, wallOnly:true },
  slats: { name: "Oak slats", color: "#d7a071", roughness: 0.61, repeat: 32, wallOnly:true },
}

export const customTexture = { name:"Your image",color:"#ffffff",roughness:0.55,repeat:72 }
export const finishStyle = finish => finish.kind === "custom" ? customTexture : finishes[finish.kind]
export const repeatSize = (finish, wall = false) =>
  (wall && finish.tile ? 40 : finishStyle(finish).repeat) * finish.size / 100

export const originalWall = { kind: "solid", color: "#ff7942", size: 100 }
export const originalFloor = { kind: "solid", color: "#45464a", size: 100 }
export const plainPlan = { walls: null, floor: null, rooms: [] }
export const roomLimit = 100

export function preset(kind) {
  return { kind, color: finishes[kind].color, size: 100 }
}

export function readFinish(value, tiles = [], wall = false) {
  const { kind, color, size, rotation, gloss } = value
  const custom = kind === "custom" && tiles && Number.isInteger(value.tile) && tiles[value.tile]
  if (typeof kind !== "string" || (!custom && !Object.hasOwn(finishes, kind)) ||
      (wall ? finishes[kind]?.floorOnly : finishes[kind]?.wallOnly) ||
      typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color) ||
      !Number.isInteger(size) || size < 25 || size > 250) throw new Error("Invalid surface finish.")
  const finish = { kind, color, size }
  if (custom) finish.tile = custom
  if (rotation !== undefined) {
    if (!Number.isInteger(rotation) || rotation < 0 || rotation >= 360) throw new Error("Invalid pattern angle.")
    finish.rotation = rotation
  }
  if (!wall && gloss !== undefined) {
    if (!Number.isInteger(gloss) || gloss < 0 || gloss > 100) throw new Error("Invalid gloss.")
    finish.gloss = gloss
  }
  return finish
}

export const wallKeys = ["finish","sideA","sideB"]
export const styledWall = wall => !!(wall.finish || wall.sideA || wall.sideB)

export function floorTiles(surfaces, walls = []) {
  const tiles = new Set()
  function add(finish) { if (finish?.tile) tiles.add(finish.tile) }
  add(surfaces.floor)
  add(surfaces.walls)
  for (const room of surfaces.rooms) add(room.finish)
  for (const wall of walls) for (const key of wallKeys) add(wall[key])
  return [...tiles]
}

export function matchingTile(tiles, tile) {
  return tiles.find(t => t === tile) ?? tiles.find(t => t.aspect === tile.aspect && t.rgb === tile.rgb)
}

// Store each imported image once per floor, even across many rooms with
// different tints or orientations. Preserve the original format for presets.
function pack(f, tiles) {
  return f?.tile ? { ...f, tile:tiles.indexOf(f.tile) } : f
}

export function packSurfaces(surfaces, tiles = floorTiles(surfaces)) {
  if (!tiles.length) return surfaces
  return { ...surfaces,tiles,floor:pack(surfaces.floor,tiles),walls:pack(surfaces.walls,tiles),
    rooms:surfaces.rooms.map(room => ({ ...room,finish:pack(room.finish,tiles) })) }
}

export function packLevel(level) {
  if (!level.surfaces) return level
  const tiles = floorTiles(level.surfaces, level.walls)
  if (!tiles.length) return level
  const walls = level.walls.map(wall => {
    if (!styledWall(wall)) return wall
    const copy = { ...wall }
    for (const key of wallKeys) if (wall[key]) copy[key] = pack(wall[key],tiles)
    return copy
  })
  return { ...level, walls, surfaces:packSurfaces(level.surfaces,tiles) }
}

export function readTiles({ tiles = [] }) {
  if (!Array.isArray(tiles) || tiles.length > textureLimit) throw new Error("Invalid floor images.")
  return tiles.map(readTile)
}

export function readSurfaces(value, decoded = readTiles(value)) {
  const { walls, floor, rooms } = value
  if (!Array.isArray(rooms) || rooms.length > roomLimit) throw new Error("Invalid room list.")
  return {
    walls: walls === null ? null : readFinish(walls,decoded,true),
    floor: floor === null ? null : readFinish(floor,decoded),
    rooms: rooms.map(({ x, y, finish }) => {
      if (![x, y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error("Invalid room location.")
      return { x, y, finish: readFinish(finish,decoded) }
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
  const [type, index, side] = target.split(":")
  if (type === "walls" || type === "wall") return walls[index]?.[side] ?? walls[index]?.finish ?? surfaces.walls ?? originalWall
  return byRoom.get(Number(index)) ?? surfaces.floor ?? originalFloor
}

function withoutFinish(wall, side) {
  if (!styledWall(wall)) return wall
  const copy = { ...wall }
  if (side) delete copy[side]
  else for (const key of wallKeys) delete copy[key]
  return copy
}

export function paint(target, finish, { walls, surfaces, rooms, plan }, replaceAll = false) {
  const [type, id, side] = target.split(":")
  const index = Number(id)
  if (finish?.tile) {
    const tile = matchingTile(floorTiles(surfaces,walls),finish.tile)
    if (tile && tile !== finish.tile) finish = { ...finish, tile }
  }
  const checked = edit => finish?.tile && floorTiles(edit.surfaces ?? surfaces,edit.walls ?? walls).length > textureLimit ? null : edit
  if (type === "wall") {
    if (side && side !== "sideA" && side !== "sideB") return null
    return checked({ walls: walls.map((wall, i) => {
      if (i !== index) return wall
      const base = withoutFinish(wall, side)
      return finish ? { ...base, [side ?? "finish"]:finish } : base
    }) })
  }
  if (type === "room") {
    const points = surfaces.rooms.filter(p => roomAt(rooms, p.x * plan.imageWidth, p.y * plan.imageHeight) !== index)
    if (finish) {
      const label = rooms[index]?.label
      if (!label || points.length >= roomLimit) return null
      points.push({ x: label.x / plan.imageWidth, y: label.y / plan.imageHeight, finish })
    }
    return checked({ surfaces: { ...surfaces, rooms: points } })
  }
  if (type === "walls") return checked({
    walls: replaceAll ? walls.map(wall => withoutFinish(wall)) : walls,
    surfaces: { ...surfaces, walls: finish },
  })
  return checked({ surfaces: { ...surfaces, floor: finish, rooms: replaceAll ? [] : surfaces.rooms } })
}
