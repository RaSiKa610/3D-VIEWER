import test from "node:test"
import assert from "node:assert/strict"
import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from "three"
import { headphones } from "../src/components/headphones.js"
import { viewerModel } from "../src/components/modelUpload.js"
import { hierarchyRows, modelHierarchy, partVisible, revealPart, selectPart, togglePart } from "../src/components/modelHierarchy.js"
import { createHistory, historyShortcut, recordChange, stepHistory } from "../src/components/editHistory.js"
import { bindMaterials, editSlot, emptyEdits, slotKey } from "../src/components/materials.js"
import { highlightMesh } from "../src/components/viewerControls.js"

test("headphones keep all 61 meshes, distinguish duplicate names and search inside closed groups", () => {
  const model = viewerModel(headphones("#ff681c"))
  const tree = modelHierarchy(model)
  assert.equal(tree.leaves.size, 61)
  const closed = hierarchyRows(tree, new Set(), "")
  assert.equal(closed.some(row => row.name === "Left ear cup"), true)
  const vents = hierarchyRows(tree, new Set(), " LEFT vent ")
  assert.equal(vents[0].name, "Left ear cup")
  assert.equal(vents.filter(row => row.mesh).length, 9)
  assert.equal(new Set(vents.map(row => row.name)).size, vents.length)
  const cup = hierarchyRows(tree, new Set(), "left ear cup")
  assert.equal(cup.length, cup[0].count + 1)
  assert.equal(hierarchyRows(tree, new Set(), "absent").length, 0)
  const row = vents.at(-1)
  assert.ok(!closed.includes(row))
  assert.ok(hierarchyRows(tree, new Set(row.parents), "").includes(row))
})

test("parent meshes stay selectable alongside child meshes, empty branches are omitted", () => {
  const parent = new Mesh(new BoxGeometry())
  const child = new Mesh(parent.geometry)
  parent.name = child.name = "Panel"
  parent.add(child, new Group())
  const model = viewerModel(parent)
  const tree = modelHierarchy(model)
  const rows = hierarchyRows(tree, new Set([parent.id]), "")
  assert.equal(rows.length, 3)
  assert.equal(rows[0].count, 2)
  assert.equal(rows[1].mesh, parent)
  assert.equal(rows[2].mesh, child)
  assert.equal(tree.leaves.get(child).name, "Panel · 2")
  const single = modelHierarchy(viewerModel(new Mesh(parent.geometry)))
  assert.equal(single.roots[0].name, "Mesh 1")
})

test("selection uses source slots even while highlighting or editing a multi-material mesh", () => {
  const materials = [new MeshStandardMaterial(), new MeshStandardMaterial()]
  const mesh = new Mesh(new BoxGeometry(), materials)
  const model = viewerModel(mesh, {})
  const edits = editSlot(emptyEdits(), mesh, 1, { color: "#123456" })
  const binding = bindMaterials(edits.targets)
  binding.update(edits.values)
  const restore = highlightMesh(mesh)
  const selected = selectPart(model, mesh, 1, true)
  assert.equal(selected.slot, 1)
  assert.equal(selected.editing, true)
  assert.equal(selected.materials[1], materials[1])
  assert.notEqual(selected.materials[1], mesh.material[1])
  assert.equal(selectPart(model, mesh, 5).slot, 0)
  assert.equal(selected.triangles, 12)
  restore()
  binding.restore()
})

test("visibility preserves earlier hides across isolation, reveal, undo and redo", () => {
  const [a, b, c] = [{ mesh: {} }, { mesh: {} }, { mesh: {} }]
  let history = createHistory()
  const parts = togglePart(history.current.parts, a, 3)
  history = recordChange(history, "parts", parts, "hide")
  const solo = { ...parts, isolated: b }
  history = recordChange(history, "parts", solo, "isolate")
  assert.equal(togglePart(solo, b, 3), solo)
  assert.equal(revealPart(solo, b.mesh), solo)
  const reveal = revealPart(solo, c.mesh)
  assert.deepEqual(reveal, parts)
  history = recordChange(history, "parts", reveal, "show")
  assert.equal(partVisible(history.current.parts, c.mesh), true)
  history = stepHistory(history, "undo")
  assert.equal(partVisible(history.current.parts, c.mesh), false)
  assert.equal(partVisible(history.current.parts, b.mesh), true)
  history = stepHistory(history, "redo")
  assert.equal(history.current.parts, reveal)
  assert.equal(partVisible(reveal, a.mesh), false)
  const last = togglePart(reveal, b, 3)
  assert.equal(togglePart(last, c, 3), last)
  assert.deepEqual(togglePart(last, a, 3).hidden, [b])
})

test("one slider gesture is one undo step and new changes invalidate redo", () => {
  const mesh = new Mesh(new BoxGeometry())
  const gesture = Symbol()
  let h = createHistory()
  const original = h.current
  for (const roughness of [0.3, 0.4, 0.9]) {
    h = recordChange(h, "edits", edits => editSlot(edits, mesh, 0, { roughness, metalness: 1 }), "finish", gesture)
  }
  assert.equal(h.past.length, 1)
  const changed = h.current
  assert.equal(changed.edits.targets[0].mesh, mesh)
  assert.equal(changed.edits.values.get(slotKey(mesh, 0)).roughness, 0.9)
  h = stepHistory(h, "undo")
  assert.equal(h.current, original)
  h = stepHistory(h, "redo")
  assert.equal(h.current, changed)
  h = recordChange(h, "edits", emptyEdits(), "reset")
  h = stepHistory(h, "undo")
  assert.equal(h.current, changed)
  h = recordChange(h, "labels", [{ id: 1, title: "Clip" }], "add label")
  assert.equal(h.future.length, 0)
  assert.equal(stepHistory(h, "redo"), h)
  h = stepHistory(h, "undo")
  assert.equal(h.current, changed)
})

test("history caps at 50, and project restore starts from saved state with no prior actions", () => {
  let h = createHistory()
  assert.equal(stepHistory(h, "undo"), h)
  for (let i = 1; i <= 60; i++) h = recordChange(h, "labels", [{ id: i }], "label")
  assert.equal(h.past.length, 50)
  for (let i = 0; i < 60; i++) h = stepHistory(h, "undo")
  assert.equal(h.current.labels[0].id, 10)
  const restored = createHistory({ ...h.current, wireframe: true })
  assert.deepEqual(restored.current, h.current)
  assert.equal(restored.future.length + restored.past.length, 0)
})

test("keyboard shortcuts leave native text undo, modal dialogs and composition alone", () => {
  const ctrlZ = { ctrlKey: true, key: "z" }
  assert.equal(historyShortcut(ctrlZ), "undo")
  assert.equal(historyShortcut({ metaKey: true, shiftKey: true, key: "Z" }), "redo")
  assert.equal(historyShortcut({ ctrlKey: true, key: "y" }), "redo")
  assert.equal(historyShortcut({ key: "z" }), undefined)
  for (const props of [{ target: { closest: () => ({}) } }, { target: { isContentEditable: true } },
    { altKey: true }, { defaultPrevented: true }, { isComposing: true }]) {
    assert.equal(historyShortcut({ ...ctrlZ, ...props }), undefined)
  }
})
