import { MeshStandardMaterial } from "three"

export function emptyEdits() {
  return { targets: [], values: new Map() }
}

export function slotKey(mesh, slot) {
  return mesh.id + "/" + slot
}

// The target list only changes when we need to attach or remove a material.
// Color and slider updates reuse the same Three.js material and textures.
export function editSlot(edits, mesh, slot, patch) {
  const key = slotKey(mesh, slot)
  const previous = edits.values.get(key)
  const next = { ...previous, ...patch }
  const values = new Map(edits.values)
  values.set(key, next)
  let targets = edits.targets
  const finish = next.roughness !== undefined
  if (!previous) targets = [...targets, { mesh, slot, key, finish }]
  else if (previous.roughness === undefined && finish) {
    targets = targets.map(t => t.key === key ? { ...t, finish } : t)
  }
  return { targets, values }
}

export function resetPart(edits, mesh) {
  const values = new Map(edits.values)
  const targets = edits.targets.filter(target => {
    if (target.mesh !== mesh) return true
    values.delete(target.key)
    return false
  })
  return { targets, values }
}

export function copyMaterial(source, useFinish) {
  if (!useFinish || source.isMeshStandardMaterial) return source.clone()
  // OBJLoader uses Phong. Keep its color, maps and render flags when moving
  // to a physically based material with roughness and metalness controls.
  const copy = new MeshStandardMaterial()
  for (const key of ["map", "alphaMap", "normalMap", "bumpMap", "bumpScale", "aoMap",
    "emissiveMap", "emissiveIntensity", "vertexColors", "flatShading", "transparent",
    "opacity", "alphaTest", "side", "depthWrite", "depthTest", "name", "visible"]) {
    if (source[key] !== undefined) copy[key] = source[key]
  }
  for (const key of ["color", "emissive", "normalScale"]) {
    if (source[key]) copy[key].copy(source[key])
  }
  return copy
}

// Keep the source textures shared. Viewer-only effects never enter a snapshot.
export function snapshotMaterials(model, edits) {
  const materials = new Map()
  return mesh => {
    const copies = model.slots.get(mesh).map(({ material, side }, slot) => {
      const edit = edits.values.get(slotKey(mesh, slot))
      if (!edit && materials.has(material)) return materials.get(material)
      const output = copyMaterial(material, true)
      output.wireframe = false
      output.side = side
      output.clippingPlanes = null
      if (edit?.color) output.color.set(edit.color)
      if (edit?.roughness !== undefined) {
        output.roughness = edit.roughness
        output.metalness = edit.metalness
      }
      if (!edit) materials.set(material, output)
      return output
    })
    return copies.length === 1 ? copies[0] : copies
  }
}

export function bindMaterials(targets) {
  const originals = new Map()
  const copies = new Map()
  for (const { mesh, slot, key, finish } of targets) {
    if (!originals.has(mesh)) {
      originals.set(mesh, mesh.material)
      if (Array.isArray(mesh.material)) mesh.material = mesh.material.slice()
    }
    const slots = Array.isArray(mesh.material)
    const source = slots ? mesh.material[slot] : mesh.material
    const copy = copyMaterial(source, finish)
    copies.set(key, copy)
    if (slots) mesh.material[slot] = copy
    else mesh.material = copy
  }
  return {
    originals,
    update(settings) {
      for (const [key, copy] of copies) {
        const { color, roughness, metalness } = settings.get(key)
        if (color) copy.color.set(color)
        if (roughness !== undefined) {
          copy.roughness = roughness
          copy.metalness = metalness
        }
      }
    },
    restore() {
      for (const [mesh, original] of originals) mesh.material = original
      for (const copy of copies.values()) copy.dispose()
    },
  }
}
