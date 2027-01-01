import { itemDimensions, itemScale } from "./furniture.js"

const meters = unit => unit === "ft" ? 0.3048 : 1

export function validCalibration(value) {
  return !!value && ["m", "ft"].includes(value.unit) && Number.isFinite(value.metersPerPixel) &&
    value.metersPerPixel >= 1e-9 && value.metersPerPixel <= 1000
}

export function calibrate(pixels, length, unit) {
  const scale = { metersPerPixel: length * meters(unit) / pixels, unit }
  return pixels > 0 && length > 0 && validCalibration(scale) ? scale : null
}

export function measured(pixels, scale, power = 1) {
  return pixels * (scale.metersPerPixel / meters(scale.unit)) ** power
}

export function dimension(pixels, scale, power = 1) {
  if (!scale) return Math.round(pixels) + " px"
  const value = measured(pixels, scale, power)
  const digits = power === 2 && Math.abs(value * 100 - Math.round(value * 100)) > 1e-7 ? 3 : 2
  const text = value > 0 && value < 10 ** -digits ? "<" + 10 ** -digits : value.toFixed(digits)
  return text + " " + scale.unit + (power === 2 ? "²" : "")
}

export function furnitureSize(plan, item) {
  const { width, depth, height } = itemDimensions(item)
  const factor = itemScale(plan, item)
  return { width: width * factor, depth: depth * factor, height: height * factor }
}

export function furniturePercent(value, dimensionAt100) {
  const percent = value / dimensionAt100 * 100
  if (!Number.isFinite(percent) || percent < 25 - 1e-8 || percent > 200 + 1e-8) return null
  return Math.max(25, Math.min(200, percent))
}
