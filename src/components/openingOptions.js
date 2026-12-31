export const styles = {
  door: { panel: "Paneled", flush: "Flush", glazed: "Glazed" },
  window: { grid: "Divided", picture: "Picture", sliding: "Sliding" },
}

export const frameColors = {
  oak: "#bc8050", walnut: "#79472d", white: "#f4eee1", charcoal: "#38404a",
}

const defaults = {
  door: { style: "panel", finish: "oak", top: 80, angle: 0, hinge: "left", side: "back" },
  window: { style: "grid", finish: "white", top: 80, sill: 35, slide: 0 },
}

export function openingOptions(opening) {
  return { ...defaults[opening.kind], ...opening.details }
}

export function readOptions(kind, details) {
  const option = { ...defaults[kind] }
  const valid = (v, a, b) => Number.isInteger(v) && v >= a && v <= b
  if (!details || typeof details !== "object" || Array.isArray(details)) throw new Error("Invalid opening.")
  for (const key of Object.keys(option)) {
    if (Object.hasOwn(details, key)) option[key] = details[key]
  }
  if (typeof option.style !== "string" || !Object.hasOwn(styles[kind], option.style) ||
      typeof option.finish !== "string" || !Object.hasOwn(frameColors, option.finish) ||
      !valid(option.top, 70, 95)) throw new Error("Invalid opening design.")
  if (kind === "door") {
    if (!valid(option.angle, 0, 90) || !["left", "right"].includes(option.hinge) ||
        !["front", "back"].includes(option.side)) throw new Error("Invalid door swing.")
  } else if (!valid(option.sill, 10, 60) || !valid(option.slide, 0, 100)) {
    throw new Error("Invalid window settings.")
  }
  return option
}

// In wall-local coordinates X runs from the first endpoint to the second.
// SVG's downward axis corresponds to positive Z in the floor scene.
export function doorSwing(options) {
  const direction = options.hinge === "left" ? 1 : -1
  const side = options.side === "front" ? 1 : -1
  return { direction, side, radians: direction * side * options.angle * Math.PI / 180 }
}
