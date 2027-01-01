export const roofColors = { slate: "#435364", clay: "#b95b3d", pine: "#386259", zinc: "#91a1aa" }
export const ceilingColors = { ivory: "#f1e8d6", white: "#fafafa", ash: "#b79976" }
export const defaultRoof = { style: "gable", pitch: 24, rotate: false, finish: "slate", ceiling: "ivory" }

export function readRoof({ style, pitch, rotate, finish, ceiling }) {
  if (!["none", "flat", "gable", "hip"].includes(style) ||
      !Number.isInteger(pitch) || pitch < 5 || pitch > 45 || typeof rotate !== "boolean" ||
      typeof finish !== "string" || !Object.hasOwn(roofColors, finish) ||
      typeof ceiling !== "string" || (ceiling !== "off" && !Object.hasOwn(ceilingColors, ceiling)))
    throw new Error("Invalid roof settings.")
  return { style, pitch, rotate, finish, ceiling }
}
