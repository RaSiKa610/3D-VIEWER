import { parseFloorPlan, readPlanFile } from "./floorEditing.js"
import { catalog, itemLimit, itemScale, readFurniture } from "./furniture.js"
import { bounds, moduleScale } from "./kitchenLayout.js"
import { validCalibration } from "./planMeasurements.js"

const presetType = "bluaxoon-kitchen"
const isUnit = item => catalog[item.kind].kitchen
const unit = plan => Math.max(plan.imageWidth, plan.imageHeight) / 1000

// Only persist whitelisted unit attributes and the scale needed to reconstruct
// distances. Keep all blueprints, surfaces, walls and room names out of presets.
function extract(plan, level) {
  const { imageWidth, imageHeight, calibration } = plan
  return {
    imageWidth, imageHeight,
    calibration: calibration ? { metersPerPixel: calibration.metersPerPixel, unit: calibration.unit } : null,
    referenceScale: moduleScale(plan, level.walls, calibration),
    furniture: readFurniture(level.furniture.filter(isUnit), plan, true),
  }
}

export function saveKitchen(plan, walls, items, calibration) {
  const data = extract({ ...plan, calibration }, { walls, furniture: items })
  if (!data.furniture.length) throw new Error("Add at least one kitchen unit first.")
  return new Blob([JSON.stringify({ type: presetType, version: 1, ...data })], { type: "application/json" })
}

function validatePreset(data) {
  const { version, imageWidth, imageHeight, referenceScale, calibration } = data
  if (version !== 1 || ![imageWidth, imageHeight].every(n => Number.isInteger(n) && n >= 1 && n <= 100000) ||
      !Number.isFinite(referenceScale) || referenceScale < 25 || referenceScale > 200 ||
      (calibration !== null && !validCalibration(calibration))) throw new Error()
  const furniture = readFurniture(data.furniture, data, true)
  if (!furniture.length || !furniture.every(isUnit)) throw new Error()
  return { imageWidth, imageHeight, referenceScale, calibration, furniture }
}

export async function readKitchens(file) {
  let sources
  try {
    const data = await readPlanFile(file)
    if (data.type === presetType) return [validatePreset(data)]
    const plan = parseFloorPlan(data)
    sources = (plan.levels ?? [plan]).map((level, i) => ({ ...extract(plan, level), floor: i + 1 }))
      .filter(source => source.furniture.length)
  } catch {
    throw new Error("Choose a valid Bluaxoon kitchen preset or saved floor plan (.json).")
  }
  if (!sources.length) throw new Error("This plan has no kitchen units.")
  return sources
}

export function importKitchen(source, { plan, walls, scale, items }) {
  const units = source.furniture
  if (items.length + units.length > itemLimit) {
    throw new Error("This floor needs space for " + units.length + " units. " + (itemLimit-items.length) + " slots available.")
  }
  // A single conversion factor for both axes and every piece preserves gaps
  // and alignment, even when the two drawings have different aspect ratios.
  const measured = !!(scale && source.calibration)
  const requested = measured ? source.calibration.metersPerPixel / scale.metersPerPixel
    : unit(plan) * moduleScale(plan, walls, scale) / (unit(source) * source.referenceScale)
  const factors = units.map(item => 100 * itemScale(source, item) / itemScale(plan, { ...item, scale: 100 }))
  const min = 25 / Math.min(...factors), max = 200 / Math.max(...factors)
  if (min > max + 1e-9) throw new Error("This drawing is too narrow to preserve the kitchen proportions.")
  const ratio = Math.min(max, Math.max(min, requested))
  const boxes = units.map(item => bounds(item, source))
  const left = Math.min(...boxes.map(b => b.left)), top = Math.min(...boxes.map(b => b.top))
  const factor = ratio / unit(plan)
  const pieces = units.map((item, i) => ({
    ...item, scale: factors[i] * ratio,
    x: (boxes[i].x - left) * factor, y: (boxes[i].y - top) * factor,
  }))
  const preset = {
    label: "Imported kitchen", pieces, measured, adjusted: Math.abs(ratio / requested - 1) > 1e-7,
    min: Math.ceil(100 * min / ratio - 1e-7), max: Math.floor(100 * max / ratio + 1e-7),
    width: (Math.max(...boxes.map(b => b.right)) - left) * factor,
    depth: (Math.max(...boxes.map(b => b.bottom)) - top) * factor,
  }
  return { preset, scale: 100, rotation: 0 }
}
