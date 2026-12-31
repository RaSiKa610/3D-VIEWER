export const environments = ["local", "city", "sunset", "night", "dawn", "warehouse", "studio"]
export const backgrounds = ["studio", "solid", "gradient", "transparent"]
export const defaultLighting = {
  exposure: 100, intensity: 100, angle: 45, tint: "#ffffff", shadow: 0,
  background: "studio", top: "#e6ecf5", bottom: "#62748b",
}

// Orbit the key light around the fitted model at the original height and distance.
export function lightPosition(angle) {
  const radians = angle * Math.PI / 180
  const radius = 5 * Math.SQRT2
  return [radius * Math.sin(radians), 5, radius * Math.cos(radians)]
}

export function castShadows(meshes) {
  const changed = []
  for (const mesh of meshes) {
    if (!mesh.castShadow) {
      changed.push(mesh)
      mesh.castShadow = true
    }
  }
  return () => {
    for (const mesh of changed) mesh.castShadow = false
  }
}

export function backdropStyle({ background, top, bottom }) {
  if (background === "solid") return { background: top }
  if (background === "gradient") return { background: `linear-gradient(${top}, ${bottom})` }
}

// The dot grid and transparency checker are viewer aids only.
export function paintBackdrop(context, width, height, { background, top, bottom }) {
  if (background === "transparent") return
  context.save()
  if (background === "studio") {
    context.scale(width, height)
    const gradient = context.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, Math.SQRT1_2 * 0.82)
    gradient.addColorStop(0, "#303134")
    gradient.addColorStop(1, "#131416")
    context.fillStyle = gradient
    context.fillRect(0, 0, 1, 1)
  } else {
    if (background === "gradient") {
      const gradient = context.createLinearGradient(0, 0, 0, height)
      gradient.addColorStop(0, top)
      gradient.addColorStop(1, bottom)
      context.fillStyle = gradient
    } else {
      context.fillStyle = top
    }
    context.fillRect(0, 0, width, height)
  }
  context.restore()
}
