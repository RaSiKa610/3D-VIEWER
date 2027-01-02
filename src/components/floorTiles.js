import { tileSize, texturePixels } from "./planTextures.js"

export const textureLimit = 8
const pixelCount = tileSize * tileSize
const decoded = new WeakMap()

// Fixed-size RGB only. Neither EXIF metadata nor external image URLs are
// accepted when reopening a plan. Alpha is flattened onto white on import.
export function readTile({ rgb, aspect }) {
  if (typeof rgb !== "string" || rgb.length !== pixelCount*4 || !/^[A-Za-z0-9+/]+$/.test(rgb) ||
      !Number.isFinite(aspect) || aspect < 0.125 || aspect > 8) throw new Error("Invalid texture image.")
  return { rgb, aspect }
}

export function encodeTile(pixels,aspect) {
  if (pixels.length !== pixelCount*4) throw new Error("Unexpected texture dimensions.")
  let rgb = ""
  for (let i=0; i<pixels.length; i+=4) rgb += String.fromCharCode(pixels[i],pixels[i+1],pixels[i+2])
  return readTile({ rgb:btoa(rgb),aspect })
}

export function floorPixels(kind,tile) {
  if (kind !== "custom") return texturePixels(kind)
  if (!decoded.has(tile)) {
    const values = atob(tile.rgb), rgba = new Uint8Array(pixelCount*4)
    for (let i=0,j=0; i<rgba.length; i+=4) {
      rgba[i] = values.charCodeAt(j++)
      rgba[i+1] = values.charCodeAt(j++)
      rgba[i+2] = values.charCodeAt(j++)
      rgba[i+3] = 255
    }
    decoded.set(tile,rgba)
  }
  return decoded.get(tile)
}

export async function importTile(file) {
  if (!["image/png","image/jpeg","image/webp"].includes(file.type) || !file.size || file.size > 8*1024*1024)
    throw new Error("Choose a PNG, JPEG or WebP up to 8 MiB.")
  let image
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new Error("This image could not be opened. Try a different PNG, JPEG or WebP.")
  }
  try {
    const aspect = image.width/image.height
    if (aspect < 0.125 || aspect > 8) throw new Error("Choose a less elongated image, up to 8:1 in either direction.")
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = tileSize
    const ctx = canvas.getContext("2d")
    ctx.fillStyle = "#fff"
    ctx.fillRect(0,0,tileSize,tileSize)
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(image,0,0,tileSize,tileSize)
    return encodeTile(ctx.getImageData(0,0,tileSize,tileSize).data,aspect)
  } finally {
    image.close()
  }
}
