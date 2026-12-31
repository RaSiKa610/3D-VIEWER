import { Vector3 } from "three"
import { backgrounds, environments } from "./lighting.js"
import { sectionAxes } from "./crossSection.js"
import { metersPerUnit, surfaceMode } from "./measurements.js"
import { emptyEdits, slotKey } from "./materials.js"

const limit = 2 * 1024 * 1024
const fingerprints = new WeakMap()

// Only read the original on the first project operation. Fixed-size chunks
// keep even a 256 MiB OBJ out of the JS heap as a single allocation.
async function fingerprint({ sample, source, format }) {
  if (sample) return "studio-v1/" + sample.toLowerCase()
  if (fingerprints.has(source)) return fingerprints.get(source)
  if (!globalThis.crypto?.subtle) throw new Error("Open the viewer over HTTPS or localhost to match model files.")
  const chunk = 4 * 1024 * 1024
  const hashes = new Uint8Array(Math.ceil(source.size / chunk) * 32)
  for (let offset = 0; offset < source.size; offset += chunk) {
    const bytes = await source.slice(offset, offset + chunk).arrayBuffer()
    const hash = await crypto.subtle.digest("SHA-256", bytes)
    hashes.set(new Uint8Array(hash), offset / chunk * 32)
  }
  const digest = await crypto.subtle.digest("SHA-256", hashes)
  const id = format + "/" + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("")
  fingerprints.set(source, id)
  return id
}

function check(valid) {
  if (!valid) throw new Error("Invalid project data. Choose a complete Bluaxoon project file.")
}

const inRange = (n, max = 1) => Number.isFinite(n) && n >= 0 && n <= max
const index = (n, length) => Number.isInteger(n) && n >= 0 && n < length
const triple = a => Array.isArray(a) && a.length === 3
const color = s => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s)

function vector(a) {
  check(triple(a) && a.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6))
  return new Vector3().fromArray(a)
}

function checkSize(file) {
  if (file.size > limit) throw new Error("Project exceeds 2 MiB. Choose a smaller project file.")
}

// Mesh order comes from the same traversal that assigns viewer labels.
// Runtime Three.js IDs and objects never go into a project file.
export async function saveProject(upload, model, state) {
  const { parts, edits, labels, measure, ...view } = state
  const ids = new Map()
  for (const mesh of model.labels.keys()) ids.set(mesh, ids.size)
  const document = {
    type: "bluaxoon", version: 1,
    model: { name: upload.name, id: await fingerprint(upload), meshes: ids.size },
    view,
    hidden: parts.hidden.map(part => ids.get(part.mesh)),
    isolated: parts.isolated ? ids.get(parts.isolated.mesh) : null,
    materials: edits.targets.map(({ mesh, slot, key }) => ({ mesh: ids.get(mesh), slot, ...edits.values.get(key) })),
    labels: labels.map(({ title, color, note, anchor }) => ({
      title, color, note, anchor: { ...anchor, mesh: ids.get(anchor.mesh) },
    })),
    measure: measure && (surfaceMode(measure.mode)
      ? { mode: measure.mode, mesh: measure.mesh ? ids.get(measure.mesh) : null, points: [] }
      : { mode: measure.mode, points: measure.points.map(p => p.toArray()) }),
  }
  const file = new Blob([JSON.stringify(document)], { type: "application/json" })
  checkSize(file)
  return file
}

function readView(view, measure, stats, format, meshAt) {
  const { position, target, time, playing, locked, wireframe, environment, spread,
    axis, section, showLabels, units, snap } = view
  check([playing, locked, wireframe, showLabels, snap].every(v => typeof v === "boolean"))
  check(time === null || inRange(time, 1e9))
  check(vector(position).distanceTo(vector(target)) > 0)
  const { orthoZoom } = view
  check(orthoZoom === undefined || (inRange(orthoZoom, 1e6) && orthoZoom >= 0.01))
  check(environments.includes(environment))
  const { lighting } = view
  if (lighting !== undefined) {
    const { exposure, intensity, angle, tint, shadow, background, top, bottom } = lighting
    check(inRange(exposure, 250) && exposure >= 10 && inRange(intensity, 300))
    check(inRange(angle, 360) && inRange(shadow, 100) && backgrounds.includes(background))
    check([tint, top, bottom].every(color))
  }
  check(axis === "auto" || sectionAxes.includes(axis))
  if (spread !== null) {
    check(!stats.hasSkin && stats.meshCount > 1 && inRange(spread, 100) && section === null && measure === null)
  }
  if (section !== null) {
    check(stats.size[sectionAxes.indexOf(section.axis)] > 0 && inRange(section.position, 100))
    check(typeof section.flipped === "boolean")
  }
  const validUnit = u => typeof u === "string" && Object.hasOwn(metersPerUnit, u)
  check((units.source === "" && units.display === "") || (validUnit(units.source) && validUnit(units.display)))
  if (format === "glb") check(units.source === "m")
  if (!format) check(units.source === "")
  if (measure !== null) {
    const { mode, points } = measure
    check(Array.isArray(points))
    if (surfaceMode(mode)) {
      check(points.length === 0)
      measure = { mode, points: [], mesh: measure.mesh === null ? null : meshAt(measure.mesh) }
    } else {
      check(["distance", "angle"].includes(mode) && points.length <= (mode === "angle" ? 3 : 2))
      measure = { mode, points: points.map(vector) }
    }
  }
  return { position, target, orthoZoom, time, playing, locked, wireframe, environment, spread, axis, section,
    lighting, showLabels, units, snap, measure }
}

function readMaterials(materials, meshAt) {
  const edits = emptyEdits()
  for (const { mesh: id, slot, color: tint, roughness, metalness } of materials) {
    const mesh = meshAt(id)
    const slots = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const key = slotKey(mesh, slot)
    check(index(slot, slots.length) && slots[slot]?.color && !edits.values.has(key))
    const finish = roughness !== undefined
    check(tint === undefined ? finish : color(tint))
    check(finish ? inRange(roughness) && inRange(metalness) : metalness === undefined)
    edits.targets.push({ mesh, slot, key, finish })
    edits.values.set(key, { color: tint, roughness, metalness })
  }
  return edits
}

function readLabel({ title, note, color: tint, anchor }, i, meshAt) {
  check(typeof title === "string" && title.trim() && title.length <= 48)
  check(typeof note === "string" && note.length <= 400 && color(tint))
  const { triangle, weights, instanceId } = anchor
  const mesh = meshAt(anchor.mesh)
  check(triple(triangle) && triangle.every(v => index(v, mesh.geometry.attributes.position.count)))
  check(triple(weights) && weights.every(w => Number.isFinite(w) && w >= -1e-6 && w <= 1.000001))
  check(Math.abs(weights[0] + weights[1] + weights[2] - 1) < 1e-6)
  check(mesh.isInstancedMesh ? index(instanceId, mesh.count) : instanceId === undefined)
  return { id: i + 1, title, note, color: tint, anchor: { mesh, triangle, weights, instanceId } }
}

// Build an independent, fully validated snapshot before touching viewer state.
export async function loadProject(file, upload, model) {
  checkSize(file)
  let data
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error("Could not read this file. Choose a Bluaxoon project JSON.")
  }
  if (data?.type !== "bluaxoon") throw new Error("Choose a Bluaxoon project JSON.")
  if (data.version !== 1) throw new Error("This project version is unsupported.")
  check(typeof data.model?.name === "string" && data.model.name.length <= 1024)
  if (data.model.id !== await fingerprint(upload)) {
    const hint = data.model.name === "Studio headphones" ? " with the original finish" : ""
    throw new Error("Different model. Open " + data.model.name + hint + " first, then restore this project.")
  }

  try {
    const meshes = [...model.labels.keys()]
    check(meshes.length === data.model.meshes)
    const meshAt = i => {
      check(index(i, meshes.length))
      return meshes[i]
    }
    const partAt = i => {
      const mesh = meshAt(i)
      return { mesh, name: model.labels.get(mesh) }
    }
    const { hidden, isolated, labels, materials } = data
    check([hidden, labels, materials].every(Array.isArray))
    check(hidden.length < Math.max(1, meshes.length) && new Set(hidden).size === hidden.length)
    if (!meshes.length) check(data.measure === null && data.view.section === null && !data.view.wireframe)
    check(isolated === null || (!hidden.includes(isolated) && hidden.length < meshes.length - 1))
    const parts = { hidden: hidden.map(partAt), isolated: isolated === null ? null : partAt(isolated) }
    return {
      ...readView(data.view, data.measure, model.stats, upload.format, meshAt), parts,
      edits: readMaterials(materials, meshAt),
      labels: labels.map((item, i) => readLabel(item, i, meshAt)),
    }
  } catch {
    throw new Error("Invalid or incompatible project data. Your current view is unchanged.")
  }
}
