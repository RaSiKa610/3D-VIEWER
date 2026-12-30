import { meshDetails } from "./viewerControls.js"

export function selectPart(model, mesh, slot = 0, editing = false) {
  const materials = model.slots.get(mesh).map(item => item.material)
  return {
    mesh, name: model.labels.get(mesh), ...meshDetails(mesh), materials,
    slot: materials[slot] ? slot : 0, editing,
  }
}

export function partVisible(parts, mesh) {
  return parts.isolated ? parts.isolated.mesh === mesh : !parts.hidden.some(item => item.mesh === mesh)
}

export function revealPart(parts, mesh) {
  if (partVisible(parts, mesh)) return parts
  return { hidden: parts.hidden.filter(item => item.mesh !== mesh), isolated: null }
}

export function togglePart(parts, part, count) {
  if (!partVisible(parts, part.mesh)) return revealPart(parts, part.mesh)
  if (parts.isolated || parts.hidden.length >= count - 1) return parts
  return { hidden: [...parts.hidden, part], isolated: null }
}

// Build on demand. Mesh identity, not a display name, connects a row to the canvas.
export function modelHierarchy(model) {
  const totals = new Map()
  const occurrences = new Map()
  for (const name of model.labels.values()) totals.set(name, (totals.get(name) || 0) + 1)
  const leaves = new Map()
  let group = 0
  function visit(node, parents) {
    const isMesh = model.labels.has(node)
    const folder = node.children.length && (node !== model.object || node.name || isMesh)
    const path = folder ? [...parents, node.id] : parents
    const children = []
    if (isMesh) {
      const label = model.labels.get(node)
      const index = (occurrences.get(label) || 0) + 1
      occurrences.set(label, index)
      const name = totals.get(label) > 1 ? label + " · " + index : label
      const leaf = { mesh: node, name, parents: path, id: "mesh-" + node.id }
      leaves.set(node, leaf)
      children.push(leaf)
    }
    for (const child of node.children) {
      for (const item of visit(child, path)) children.push(item)
    }
    if (!folder || !children.length) return children
    const count = children.reduce((total, child) => total + (child.count ?? 1), 0)
    const name = node.name.trim() || "Group " + (++group)
    return [{ name, count, id: node.id, parents, children }]
  }
  return { roots: visit(model.object, []), leaves }
}

export function hierarchyRows(tree, expanded, query) {
  const filter = query.trim().toLowerCase()
  const rows = []
  function add(row, parentMatches) {
    const matches = parentMatches || row.name.toLowerCase().includes(filter)
    if (!row.children) {
      if (matches) rows.push(row)
      return
    }
    const start = rows.length
    rows.push(row)
    if (!filter && !expanded.has(row.id)) return
    for (const child of row.children) add(child, matches)
    if (rows.length === start + 1) rows.pop()
  }
  for (const row of tree.roots) add(row, false)
  return rows
}
