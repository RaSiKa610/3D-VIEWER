import { defaultLighting, followMounts } from "./floorLighting.js"
import { refitDecor } from "./decor.js"
import { plainPlan } from "./planFinishes.js"
import { defaultRoof } from "./roofSettings.js"
import { defaultYard } from "./landscape.js"

export const floorLimit = 6

export function floorData({ walls = [], furniture = [], outlines = [], surfaces = plainPlan,
  lighting = defaultLighting, stair = null, roomNames = [] } = {}) {
  return { walls, furniture, outlines, surfaces, lighting, stair, roomNames }
}

// Keep files and their alignment in undo history, outside floorData's JSON whitelist.
function editorFloor(level = {}) {
  return { ...floorData(level), blueprint: level.blueprint ?? null }
}

export function startBuilding(plan) {
  const levels = (plan.levels ?? [plan]).map(editorFloor)
  if (plan.source) levels[0].blueprint = { source: plan.source, previewPng: plan.previewPng }
  const active = plan.active ?? 0
  return { levels, active, imageWidth:plan.imageWidth, imageHeight:plan.imageHeight, calibration: plan.calibration ?? null, roof: plan.roof ?? defaultRoof,
    yard: plan.yard ?? defaultYard, ...levels[active], past: [], future: [] }
}

function snapshot({ levels, active, calibration, roof, yard, imageWidth, imageHeight }) {
  return { levels, active, calibration, roof, yard, imageWidth, imageHeight, ...levels[active] }
}

// Edits store immutable floor references. Navigation alone never consumes an
// undo step and a structural undo restores both ends of a staircase.
export function editBuilding(state, action) {
  const { type, gesture } = action
  const { past, future } = state
  let { levels, active, calibration, roof, yard } = state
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
  if (type === "importBlueprint") {
    const { index, fit } = action
    if (!fit || fit.outside || !fit.walls.length || index >= floorLimit ||
        (index !== active && index !== levels.length)) return state
    const floor = levels[index] ?? editorFloor()
    levels = levels.slice()
    const furniture = refitDecor(floor,fit.walls,state,true)
    levels[index] = { ...floor, furniture, walls: fit.walls, blueprint: fit.blueprint, outlines: [], roomNames: [],
      lighting: followMounts(floor, { ...floor,furniture }, true),
      surfaces: { ...floor.surfaces, rooms: [] } }
    active = index
  } else if (type === "blank" || type === "duplicate") {
    if (levels.length >= floorLimit) return state
    const added = type === "duplicate" ? { ...levels[active], stair: null } : editorFloor()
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
    roof = action.initial.roof
    yard = action.initial.yard
  } else if (action.yard) {
    yard = action.yard
    if (yard.items === state.yard.items && yard.ground === state.yard.ground && yard.facade === state.yard.facade) return state
  } else if (action.roof) {
    roof = action.roof
    if (Object.keys(roof).every(key => roof[key] === state.roof[key])) return state
  } else {
    if ("calibration" in action) calibration = action.calibration
    const changed = editorFloor({ ...levels[active], ...action })
    if (action.walls && !action.furniture) changed.furniture = refitDecor(state,action.walls,state)
    if (!action.lighting && (action.walls || action.furniture)) changed.lighting = followMounts(state, changed)
    if (active === levels.length - 1) changed.stair = null
    if (Object.keys(changed).some(key => changed[key] !== state[key])) {
      levels = levels.map((floor, i) => i === active ? changed : floor)
    } else if (calibration === state.calibration) return state
  }
  return { levels, active, calibration, roof, yard, imageWidth:state.imageWidth, imageHeight:state.imageHeight,
    ...levels[active], gesture, future: [],
    past: gesture && gesture === state.gesture ? past : [...past.slice(-49), before] }
}
