import { emptyEdits } from "./materials.js"

const limit = 50

// Only keep immutable edit state. Three objects, geometry and textures stay shared.
export function createHistory(project) {
  const current = project
    ? { parts: project.parts, edits: project.edits, labels: project.labels }
    : { parts: { hidden: [], isolated: null }, edits: emptyEdits(), labels: [] }
  return { current, past: [], future: [], gesture: null }
}

export function recordChange(history, field, update, title, gesture = null) {
  const { current, past } = history
  const previous = current[field]
  const value = typeof update === "function" ? update(previous) : update
  if (value === previous) return history
  const continued = gesture !== null && gesture === history.gesture
  return {
    current: { ...current, [field]: value },
    past: continued ? past : [...past.slice(1 - limit), { state: current, title }],
    future: [],
    gesture,
  }
}

export function stepHistory(history, direction) {
  const from = direction === "undo" ? "past" : "future"
  const to = from === "past" ? "future" : "past"
  const entry = history[from].at(-1)
  if (!entry) return history
  return {
    current: entry.state,
    [from]: history[from].slice(0, -1),
    [to]: [...history[to], { state: history.current, title: entry.title }],
    gesture: null,
  }
}

export function historyShortcut(event) {
  if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.isComposing) return
  const target = event.target
  if (target?.isContentEditable || target?.closest?.("dialog, textarea, select, input:not([type=range])")) return
  const key = event.key.toLowerCase()
  if (key === "z") return event.shiftKey ? "redo" : "undo"
  if (key === "y" && !event.shiftKey) return "redo"
}
