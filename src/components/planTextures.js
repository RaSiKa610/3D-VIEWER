// Periodic value noise keeps seams out of repeated tiles. Both the material
// cards and the 3D view use the same deterministic grayscale pixels.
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

export function texturePixels(kind) {
  if (!cache.has(kind)) {
    const bytes = new Uint8Array(tileSize * tileSize * 4)
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const n = 4 * (y * tileSize + x)
        bytes[n] = bytes[n + 1] = bytes[n + 2] = Math.min(255, tone(kind, x, y))
        bytes[n + 3] = 255
      }
    }
    cache.set(kind, bytes)
  }
  return cache.get(kind)
}
