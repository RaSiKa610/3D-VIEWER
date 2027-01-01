import { defaultLighting } from "./floorLighting.js"
import { plainPlan } from "./planFinishes.js"

export const floorLimit = 6

export function floorData({ walls = [], furniture = [], outlines = [], surfaces = plainPlan,
  lighting = defaultLighting, stair = null } = {}) {
  return { walls, furniture, outlines, surfaces, lighting, stair }
}

export function startBuilding(plan) {
  const levels = (plan.levels ?? [plan]).map(floorData)
  const active = plan.active ?? 0
  return { levels, active, calibration: plan.calibration ?? null, ...levels[active], past: [], future: [] }
}

function snapshot({ levels, active, calibration }) {
  return { levels, active, calibration, ...levels[active] }
}

// Edits store immutable floor references. Navigation alone never consumes an
// undo step and a structural undo restores both ends of a staircase.
export function editBuilding(state, action) {
  const { type, gesture } = action
  const { past, future } = state
  let { levels, active, calibration } = state
  const before = snapshot(state)
  if (type === "undo") return past.length ? {
    ...past.at(-1), past: past.slice(0, -1), future: [before, ...future],
  } : state
  if (type === "redo") return future.length ? {
    ...future[0], past: [...past, before], future: future.slice(1),
  } : state
  if (type === "switch") {
    if (!Number.isInteger(action.index) || !levels[action.index]) return state
    return { ...state, ...levels[action.index], active: action.index, gesture: undefined }
  }
  if (type === "blank" || type === "duplicate") {
    if (levels.length >= floorLimit) return state
    const added = type === "duplicate" ? { ...levels[active], stair: null } : floorData()
    levels = [...levels, added]
    active = levels.length - 1
  } else if (type === "removeFloor") {
    if (!active) return state
    levels = levels.filter((_, i) => i !== active)
    active--
    levels[active] = { ...levels[active], stair: null }
  } else if (type === "restore") {
    levels = action.initial.levels
    active = action.initial.active
    calibration = action.initial.calibration
  } else {
    if ("calibration" in action) calibration = action.calibration
    const changed = floorData({ ...levels[active], ...action })
    if (active === levels.length - 1) changed.stair = null
    if (Object.keys(changed).some(key => changed[key] !== state[key])) {
      levels = levels.map((floor, i) => i === active ? changed : floor)
    } else if (calibration === state.calibration) return state
  }
  return { levels, active, calibration, ...levels[active], gesture, future: [],
    past: gesture && gesture === state.gesture ? past : [...past.slice(-49), before] }
}
