// Periodic value noise keeps seams out of repeated tiles. Both the material
// cards and the 2D and 3D views use the same deterministic pixels.
export const tileSize = 128
const cache = new Map()
const mix = (a, b, t) => a + (b - a) * t
const smooth = t => t * t * (3 - 2 * t)

function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)
  n = Math.imul(n ^ n >>> 16, 2246822519)
  return ((n ^ n >>> 13) >>> 0) / 4294967296
}

function noise(x, y, count) {
  const u = x * count, v = y * count
  const a = Math.floor(u), b = Math.floor(v)
  const s = smooth(u - a), t = smooth(v - b)
  const right = (a + 1) % count, bottom = (b + 1) % count
  return mix(mix(hash(a, b), hash(right, b), s), mix(hash(a, bottom), hash(right, bottom), s), t)
}

function tone(kind, x, y) {
  const u = x / tileSize, v = y / tileSize
  const speck = hash(x, y)
  switch (kind) {
    case "stripes": {
      const offset = x % 32
      const base = offset < 15 ? 246 : offset === 17 || offset === 29 ? 117 : offset > 19 && offset < 27 ? 160 : 221
      return base + speck*7 - (y%2)*5 - (x%2)*5
    }
    case "slats": {
      const p = x%16
      if (p < 3) return 36 + p*9 + speck*9
      if (p === 3) return 135
      const grain = Math.sin(3.5*x + Math.sin(v*2*Math.PI)*1.4) * 13
      return 182 + hash(Math.floor(x/16),1)*33 + grain + (p === 4 ? 32 : 0) + speck*9
    }
    case "herringbone": {
      // Eight plank widths per repeat. Alternating runs meet at right angles.
      const a = Math.floor(x/16), b = Math.floor(y/16), run = (a-b+8)%8
      const across = run < 4
      const along = across ? run*16+x%16 : (7-run)*16+y%16
      const cross = across ? y%16 : x%16
      if (!cross || !along) return 95
      const seed = across ? hash(1,b) : hash(a,3)
      const grain = cross+0.5*Math.sin(0.12*along+seed*13)+0.2*Math.sin(0.29*along)
      return 183+seed*55+Math.sin(grain*2.6)*10+Math.sin(grain*5.1)*6+speck*9
    }
    case "checker": {
      if (!(x%32) || !(y%32)) return 155
      const pale = (Math.floor(x/32)+Math.floor(y/32))%2
      const marble = tone("marble",x,y)
      return pale ? marble : 48+(255-marble)*0.47
    }
    case "brick":
    case "wood": {
      const wood = kind === "wood"
      const row = Math.floor(y / 16)
      const length = wood ? 64 : 32
      const offset = wood ? (17 * row) % length : row % 2 * 16
      const column = Math.floor((x + offset) / length) % (128 / length)
      const edge = Math.min((x + offset) % length, y % 16)
      if (!edge) return wood ? 124 : 116
      const base = 204 + 40 * hash(column + 7, row)
      if (!wood) return base + speck * 12 + (edge === 1 ? 9 : 0)
      const band = 7 * v + 0.08 * Math.sin(6.283 * u + row) + 0.03 * Math.sin(12.566 * u)
      return base + 11 * Math.sin(band * 42) + 6 * Math.sin(band * 95) + 6 * speck
    }
    case "tile": {
      const edge = Math.min(x % 64, y % 64)
      return edge < 2 ? 125 : edge === 2 ? 255 : 225 + 22 * noise(u, v, 4) + 6 * speck
    }
    case "marble": {
      const drift = noise(u, v, 4) + 0.27 * noise(u, v, 12) + 0.085 * noise(u, v, 32)
      const vein = Math.abs(Math.sin(Math.PI * (u + 2 * v + drift)))
      return 215 + 32 * drift - 80 * Math.exp(-vein * 10)
    }
    case "terrazzo": {
      const a = Math.floor(x / 8), b = Math.floor(y / 8)
      const dx = x % 8 - 2 - 4 * hash(a, b), dy = y % 8 - 2 - 4 * hash(b + 2, a)
      return Math.abs(dx) + Math.abs(dy + dx * 0.45) < 0.9 + 2.4 * hash(a + 7, b)
        ? 80 + 185 * hash(b + 2, a + 4) : 235 + 14 * speck
    }
    case "carpet": return 181 + 60 * speck + 14 * ((x + y) % 2)
    case "concrete": return 182 + 45 * noise(u, v, 5) + 22 * noise(u, v, 20) + 16 * speck
    case "plaster": return 222 + 16 * noise(u, v, 10) + 18 * speck
    default: return 255
  }
}

// A quarter turn of the same petal in each corner makes a continuous
// two-color cement tile. Keep the colored pixels tintable in the editor.
function floral(x,y) {
  const a = ((x%64)+0.5)/32-1, b = ((y%64)+0.5)/32-1
  const r = Math.hypot(a,b), angle = Math.atan2(a,b)
  const edge = Math.min(1-Math.abs(a),1-Math.abs(b))
  if (edge < 0.03) return [159,155,143]
  if (r < 0.13 || Math.hypot(1-Math.abs(a),1-Math.abs(b)) < 0.23) return [196,118,70]
  if (r < 0.19 || r < 0.53+0.28*Math.cos(angle*4) || r > 1.07) return [37,77,94]
  if (r < 0.65+0.28*Math.cos(angle*4) || edge < 0.1) return [103,155,150]
  return [250,240,213]
}

// Overlapping scallops with fine brass rays, staggered by half a repeat.
function fan(x,y) {
  const row = Math.floor(y/32)
  for (let i=row+1; i>=row; i--) {
    const u = (x + 32*(i%2) + 0.5)%64 - 32
    const v = (i+1)*32 - (y+0.5)
    const r = Math.hypot(u,v)
    if (r > 45) continue
    const ray = Math.abs(Math.sin(12*Math.atan2(u,v))) * r
    if (r > 43 || (r > 39 && r < 40) || r < 5 || (r < 38 && ray < 5)) return [222,183,114]
    const shade = 16*Math.sin(r*0.07)
    return [24,58+shade,65+shade]
  }
  return [24,58,65]
}

export function texturePixels(kind) {
  if (!cache.has(kind)) {
    const bytes = new Uint8Array(tileSize * tileSize * 4)
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const n = 4 * (y * tileSize + x)
        if (kind === "fan") bytes.set(fan(x,y),n)
        else if (kind === "floral") bytes.set(floral(x,y),n)
        else bytes[n] = bytes[n + 1] = bytes[n + 2] = Math.min(255, tone(kind, x, y))
        bytes[n + 3] = 255
      }
    }
    cache.set(kind, bytes)
  }
  return cache.get(kind)
}
