import { wallLimit } from "./floorEditing.js"

const backend = (import.meta.env?.VITE_BACKEND_URL || "").trim().replace(/\/+$/, "")

export function blueprintError(image) {
  if (!/\.(png|jpe?g)$/i.test(image.name)) return "Choose a PNG or JPEG image."
  if (image.size > 15 * 1024 * 1024) return "Choose an image under 15 MiB."
  return null
}

export async function detectBlueprint(file, signal, preview = true) {
  const error = blueprintError(file)
  if (error) throw new Error(error)
  const body = new FormData()
  body.append("image", file)
  let response
  try {
    response = await fetch(backend + "/upload-floorplan" + (preview ? "" : "?preview=0"),
      { method: "POST", body, signal })
  } catch (err) {
    if (signal.aborted) throw err
    throw new Error("Could not reach the floor plan service. Check your connection and try again.")
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (typeof data?.error === "string") throw new Error(data.error)
    throw new Error(response.status === 413 ? "This upload exceeds the server's size limit. Try a smaller image."
      : "Floor plan service returned HTTP " + response.status + ". Please try again.")
  }
  const { imageWidth, imageHeight, walls, previewPng } = data ?? {}
  const unit = n => Number.isFinite(n) && n >= 0 && n <= 1
  if (![imageWidth, imageHeight].every(n => Number.isInteger(n) && n > 0 && n <= 100000) ||
      !Array.isArray(walls) || !walls.length || walls.length > wallLimit ||
      walls.some(w => !w || ![w.x1, w.y1, w.x2, w.y2, w.thickness].every(unit) ||
        !w.thickness || (w.x1 === w.x2 && w.y1 === w.y2)) ||
      (preview && (!previewPng || typeof previewPng !== "string"))) {
    throw new Error("The floor plan service returned an unexpected response. Check the API address.")
  }
  return { imageWidth, imageHeight, walls, source: file, ...(preview && { previewPng }) }
}
