import { doorSwing, frameColors } from "./openingOptions.js"

const sides = [-1, 1]
const brass = "#e8b267", steel = "#a1acb3", gasket = "#303941"

export const windowRail = (width, height, headroom) => Math.min(Math.min(width,height*1.35)*0.044,headroom*0.95)

// Use the same hinge and leaf coordinates for rendering and walking.
export function doorLayout(frame) {
  const { direction, side, radians } = doorSwing(frame.options)
  const unit = Math.min(frame.width, frame.top * 0.55)
  const rail = unit * 0.052
  const inner = frame.width - 2 * rail
  const hinge = -direction * inner / 2
  const pivot = side * (frame.thickness / 2 + rail * 0.35)
  const leaf = inner - rail * 0.12, t = unit * 0.048
  function point(along, out = 0) {
    const a = along * direction, b = side * (out - t / 2)
    return [hinge + a * Math.cos(radians) - b * Math.sin(radians),
      pivot + a * Math.sin(radians) + b * Math.cos(radians)]
  }
  return { hinge, pivot, leaf, t, radians, rail, point }
}

// Assemble parts in the wall's local frame, then rotate the entire assembly
// into plan space. All dimensions are derived from the actual cutout.
export function openingParts(openings) {
  const parts = []
  for (const frame of openings) {
    const { index, x, z, angle, width: w, thickness: depth, bottom, top, kind, options } = frame
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const height = top - bottom
    const door = kind === "door"
    const layout = door && doorLayout(frame)
    const rail = door ? layout.rail : windowRail(w,height,frame.wallHeight-top)
    const paint = frameColors[options.finish]
    const surface = ["oak", "walnut"].includes(options.finish) ? "wood" : "paint"
    const inner = w - 2 * rail
    const casing = rail * 0.35
    function add(u, y, v, width, h, d, material = surface, color = paint, shade = 1, yaw = 0) {
      parts.push({ index, slot: frame.slot, x: x + u * cos + v * sin, y: y + bottom, z: z - u * sin + v * cos,
        width, height: h, depth: d, angle: angle + yaw, material, color, shade })
    }
    // Recessed jambs, head, and trim on both wall faces.
    for (const s of sides) {
      add(s * (w - rail) / 2, height / 2, 0, rail, height, depth, surface, paint, 0.8)
      for (const face of sides) {
        add(s * w / 2, (height + rail) / 2, face * (depth + casing) / 2,
          rail * 1.8, height + rail, casing)
      }
    }
    add(0, height - rail / 2, 0, inner, rail, depth, surface, paint, 0.85)
    for (const face of sides) {
      add(0, height, face * (depth + casing) / 2, w - 1.8 * rail, 2 * rail, casing)
    }

    if (door) {
      const { hinge, pivot, leaf, t, radians, point } = layout
      const h = height - 1.2 * rail
      // Position every inset and handle relative to the hinge, including the
      // offset of the closed leaf behind the outer face of the frame.
      function panel(along, y, out, width, size, thickness, material, color, shade) {
        const [u, v] = point(along, out)
        add(u, y + rail * 0.1, v, width, size, thickness, material, color, shade, -radians)
      }
      const mid = leaf / 2
      if (options.style === "glazed") {
        for (const s of sides) panel(mid + s * leaf * 0.44, h / 2, 0, leaf * 0.12, h, t)
        panel(mid, h * 0.14, 0, leaf * 0.76, h * 0.28, t)
        panel(mid, h * 0.95, 0, leaf * 0.76, h * 0.1, t)
        panel(mid, h * 0.59, 0, leaf * 0.76, h * 0.62, t * 0.18, "glass", "#b4e3ee")
        panel(mid, h * 0.59, 0, rail * 0.5, h * 0.62, t * 0.84)
        for (const level of [0.49, 0.7]) panel(mid, h * level, 0, leaf * 0.76, rail * 0.5, t * 0.8)
      } else {
        panel(mid, h / 2, 0, leaf, h, t)
        if (options.style === "panel") {
          for (const face of sides) for (const [level, span] of [[0.255, 0.33], [0.71, 0.435]]) {
            panel(mid, h * level, face * t * 0.53, leaf * 0.75, h * span, t * 0.09, surface, paint, 0.5)
            panel(mid, h * level, face * t * 0.595, leaf * 0.69, h * span - rail, t * 0.08, surface, paint, 1.16)
            panel(mid, h * level, face * t * 0.66, leaf * 0.61, h * span - 2 * rail, t * 0.08, surface, paint, 0.88)
          }
        }
      }
      for (const level of [0.14, 0.5, 0.86]) {
        add(hinge, h * level, pivot, t * 0.42, h * 0.055, t * 0.42, "pin", brass)
      }
      for (const face of sides) {
        panel(leaf * 0.936, h * 0.46, face * t * 0.57, t * 1.2, t * 2.2, t * 0.24, "metal", brass)
        panel(leaf * 0.936, h * 0.47, face * t, t * 0.42, t * 0.42, t * 0.85, "metal", brass)
        panel(leaf * 0.88, h * 0.47, face * t * 1.42, leaf * 0.15, t * 0.45, t * 0.5, "metal", brass)
      }
    } else {
      add(0, rail / 2, 0, inner, rail, depth)
      add(0, 0, 0, w + 3 * rail, rail * 0.64, depth + 2.6 * rail, surface, paint, 1.1)
      const h = height - 2 * rail
      const sash = rail * 0.7, thickness = Math.min(depth * 0.42, rail * 1.25)
      const sliding = options.style === "sliding"
      const span = sliding ? (inner + sash) / 2 : inner
      const travel = (inner - span) / 2
      for (const s of sliding ? sides : [0]) {
        const u = s < 0 ? travel * (2 * options.slide / 100 - 1) : s * travel
        const v = s * thickness * 0.56
        const y = height / 2
        for (const edge of sides) {
          add(u + edge * (span - sash) / 2, y, v, sash, h, thickness)
          add(u, y + edge * (h - sash) / 2, v, span - 2 * sash, sash, thickness)
        }
        add(u, y, v, span - 2 * sash, h - 2 * sash, thickness * 0.12, "glass", "#abdce9")
        if (options.style === "grid") {
          const count = Math.max(2, Math.min(5, Math.round(span / h * 1.2)))
          for (let i = 1; i < count; i++) add(span * (i / count - 0.5), y, 0, sash, h - 2 * sash, thickness * 0.86)
          add(0, y + 0.15 * h, 0, span - 2 * sash, sash * 0.8, thickness * 0.9)
        }
        if (s < 0) {
          const handle = u + span / 2 - sash / 2
          add(handle, y, v - thickness * 0.58, sash * 0.75, h * 0.18, thickness * 0.2, "metal", gasket)
          add(handle, y, v - thickness * 0.75, sash * 0.35, h * 0.14, thickness * 0.24, "metal", steel)
        }
      }
    }
  }
  return parts
}
