import { Component, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import { Link, Navigate, useOutletContext, useSearchParams } from "react-router-dom"
import { Bath, Box, CookingPot, Download, DraftingCompass, FilePlus2, Magnet, MousePointer2, PencilLine,
  Footprints, House, Layers, Lightbulb, PaintRoller, Play, Plus, Redo2, RotateCcw, Ruler, Sofa, Tags, Trash2, Trees, Undo2 } from "lucide-react"
import FloorPlanViewer from "../components/FloorPlanViewer"
import BuildingPreview from "../components/BuildingPreview"
import WalkRecorder from "../components/WalkRecorder.jsx"
import PlanBoard from "../components/PlanBoard"
import SurfacePanel from "../components/SurfacePanel"
import FloorLightingPanel, { WalkLighting } from "../components/FloorLightingPanel"
import { connectLamp, defaultLighting, hasLamp, lightLimit, newLight, placeLight } from "../components/floorLighting"
import { mountedLights } from "../components/lightMounts"
import OpeningControls from "../components/OpeningControls"
import { openingOptions } from "../components/openingOptions"
import { insertOpening, largestGap, openingLimit, openingSpace, wallOpenings, withOpenings } from "../components/wallOpenings"
import { paint, preset, locateFinishes, roomAt, roomLimit } from "../components/planFinishes"
import { FurniturePanel } from "../components/Furniture.jsx"
import { catalog, itemCategory, itemLimit, newItem, placeItem, sampleFurniture } from "../components/furniture"
import { bathStyles, styleBathroom } from "../components/bathroom"
import { coordinateRoom } from "../components/interiors"
import { fitDecor, mountedKind } from "../components/decor"
import { kitchenTool, allLayouts, placement } from "../components/kitchenLayout"
import DisplaySlider from "../components/DisplaySlider"
import { MeasurePanel, WallPicker } from "../components/FloorMeasures.jsx"
import { dimension } from "../components/planMeasurements"
import { cornerLimit, outlineLimit, outlineRoom, planRooms } from "../components/planRooms"
import { defaultHeight, samplePlan, saveBuilding, wallLength, wallLimit } from "../components/floorEditing"
import { startBuilding, editBuilding } from "../components/building"
import { defaultStair, levelRise, linkedFlights } from "../components/stairs"
import FloorPanel from "../components/FloorPanel"
import RoofPanel from "../components/RoofPanel"
import { defaultRoof } from "../components/roofSettings"
import { defaultYard, gardenSample, plants } from "../components/landscape"
import useYard from "../components/useYard"
import YardPanel from "../components/YardPanel"
import { roomLabels, renameRoom } from "../components/roomLabels"
import { RoomPanel } from "../components/RoomLabels.jsx"
import "./floorEditor.css"

// Keep the editor and its unsaved history mounted if a preview fails.
// Reset only a failed preview on mode changes so Walk can reuse the canvas.
class FloorPreview extends Component {
  state = { mode: this.props.mode, failed: false }

  static getDerivedStateFromProps({ mode }, state) {
    return state.mode === mode ? null : { mode, failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    const { children, mode, back } = this.props
    if (!this.state.failed) return children
    return <section className="graphics-notice plan-notice">
      <div role="alert">
        <h2>{mode} preview unavailable</h2>
        <p>Your edits are still here. Save the plan before refreshing the page.</p>
      </div>
      <div>
        <button className="primary-btn" onClick={() => this.setState({ failed: false })}>Retry preview</button>
        {back && <button className="secondary-btn" onClick={back}>Back to floor</button>}
      </div>
    </section>
  }
}

function WallSettings({ plan, walls, selected, select, change, remove, scale, inspecting, inspect, slot, chooseSlot, removeOpening }) {
  const wall = walls[selected]
  const size = Math.max(plan.imageWidth, plan.imageHeight)
  const gesture = useRef(null)
  const patch = value => change({ ...wall, ...value }, gesture.current)
  const list = wallOpenings(wall)
  const opening = list[slot]
  const limit = walls.reduce((n, item) => n + wallOpenings(item).length, 0) >= openingLimit
  const available = !limit && largestGap(list)
  function add(kind) {
    const doorWidth = 0.4 * (wall.height ?? defaultHeight) * size / wallLength(wall, plan)
    const next = insertOpening(list, kind, kind === "door" ? doorWidth : 0.3)
    if (!next || limit) return
    change(withOpenings(wall, next.list))
    chooseSlot(next.slot)
  }
  function replace(value) {
    change(withOpenings(wall, list.map((item, i) => i === slot ? value : item)), gesture.current)
    chooseSlot(slot)
  }
  const options = opening && openingOptions(opening)
  const openingHeight = options && (options.top - (options.sill ?? 0)) / 100 * (wall.height ?? defaultHeight) * size
  return (
    <div className="tool-group wall-settings" onPointerDown={e => {
      if (e.target.type === "range") gesture.current = Symbol()
    }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
      <h2>Wall properties</h2>
      <WallPicker {...{ walls, plan, selected, select, scale }} showOpenings/>
      {wall ? <>
        {scale && <p>Thickness {dimension(wall.thickness * size, scale)} · Height {dimension((wall.height ?? defaultHeight) * size, scale)}
          {opening && " · Opening " + dimension(opening.width * wallLength(wall, plan), scale) + " × " + dimension(openingHeight, scale)}</p>}
        <div className="toggle-row add-openings" role="group" aria-label="Add opening">
          <button disabled={!available} onClick={() => add("door")}><Plus/>Add door</button>
          <button disabled={!available} onClick={() => add("window")}><Plus/>Add window</button>
        </div>
        {!available && <p>{limit ? "Opening limit reached for this plan." : "Move or narrow an opening to make more space."}</p>}
        {opening && <>
          <div className="opening-picker">
            <select aria-label="Selected opening" value={slot} onChange={e => chooseSlot(Number(e.target.value))}>
              {list.map((item, i) => <option key={i} value={i}>
                {i + 1} · {item.kind === "door" ? "Door" : "Window"} at {Math.round(item.center * 100)}%
              </option>)}
            </select>
            <button aria-label="Remove opening" title="Remove opening" onClick={removeOpening}><Trash2/></button>
          </div>
          <div className="toggle-row" role="group" aria-label="Opening type">
            {["door", "window"].map(kind => <button key={kind} aria-pressed={opening.kind === kind} onClick={() => {
              if (opening.kind !== kind) replace({ center: opening.center, width: opening.width, kind })
            }}>{kind === "door" ? "Door" : "Window"}</button>)}
          </div>
          <OpeningControls {...{ opening, inspect, inspecting }} space={openingSpace(list, slot)} update={replace}/>
        </>}
        <DisplaySlider label="Thickness" unit=" px" min={1} max={Math.ceil(size * Math.max(0.07, wall.thickness))}
          value={Math.max(1, Math.round(wall.thickness * size))} onChange={value => patch({ thickness: value / size })}/>
        <DisplaySlider label="Height" unit=" px" min={Math.max(1, Math.ceil(size * 0.01))}
          max={Math.ceil(size * Math.max(0.2, wall.height ?? defaultHeight))}
          value={Math.round((wall.height ?? defaultHeight) * size)} onChange={value => patch({ height: value / size })}/>
        <button className="remove-wall" onClick={remove}><Trash2/>Delete wall</button>
      </> : <p>Select a wall in either view to change its height, thickness or opening.</p>}
    </div>
  )
}

const empty = []
const furnishedPlan = { ...samplePlan, furniture: sampleFurniture }
const kitchenHouse = { ...samplePlan, furniture: sampleFurniture.slice(0, 10) }
const styledPlan = {
  ...furnishedPlan,
  walls: samplePlan.walls.map((wall, i) => i === 0 ? { ...wall, finish: preset("brick") } : wall),
  surfaces: { walls: preset("plaster"), floor: preset("wood"), rooms: [
    { x: 0.7, y: 0.3, finish: preset("carpet") },
    { x: 0.7, y: 0.7, finish: preset("tile") },
  ] },
}

const openingPlan = {
  ...styledPlan,
  walls: styledPlan.walls.map((wall, i) => {
    const result = { ...wall, height: 0.13 }
    const opening = wall.opening
    if (!opening) return result
    const details = opening.kind === "door"
      ? { angle: i === 5 ? 32 : 0, side: "front", style: i === 7 ? "glazed" : "panel" }
      : { style: i === 4 ? "sliding" : i === 2 ? "picture" : "grid", finish: i === 0 ? "charcoal" : "white" }
    const width = opening.kind === "door" ? 60 / wallLength(wall, samplePlan) : opening.width
    return { ...result, opening: { ...opening, width, details } }
  }),
}

const multiPlan = {
  ...openingPlan,
  walls: openingPlan.walls.map((wall, index) => index !== 5 ? wall : withOpenings(wall, [
    { kind: "window", center: 0.12, width: 0.14, details: { style: "grid", finish: "white" } },
    { ...wall.opening, center: 0.32 },
    { kind: "window", center: 0.54, width: 0.16, details: { style: "sliding", slide: 35 } },
    { kind: "door", center: 0.76, width: 0.13, details: { style: "glazed", hinge: "right", finish: "walnut" } },
  ])),
}

const lightingPlan = {
  ...multiPlan,
  lighting: { ...defaultLighting, mode: "night", lights: [
    newLight(0.31, 0.33), newLight(0.32, 0.65),
    { ...newLight(0.73, 0.31), tone: "neutral" },
    { ...newLight(0.75, 0.71), tone: "cool", brightness: 95 },
  ] },
}

const buildingPlan = {
  ...multiPlan,
  levels: [
    { ...multiPlan, stair: { ...defaultStair, x: 0.165, y: 0.48, rotation: 90, width: 6 } },
    { ...openingPlan, surfaces: { walls: preset("plaster"), floor: preset("tile"), rooms: [] },
      walls: openingPlan.walls.map((wall, i) => i === 5 ? {
        ...wall, opening: { kind: "window", center: 0.5, width: 0.6, details: { style: "picture" } },
      } : wall),
      furniture: [sampleFurniture[8], sampleFurniture[9], sampleFurniture[10], sampleFurniture[11],
        { ...sampleFurniture[8], x: 0.36, y: 0.32 }, { ...sampleFurniture[2], x: 0.35, y: 0.69 }] },
  ],
}

const roofPlan = { ...buildingPlan, roof: { ...defaultRoof, finish: "clay" } }
const labelPlan = { ...buildingPlan, calibration: { metersPerPixel: 0.012, unit: "m" } }
const exteriorPlan = { ...buildingPlan, roof: { ...defaultRoof, style: "hip", pitch: 28 }, yard: gardenSample }

const kitchenRoom = {
  imageWidth: 1000, imageHeight: 700, calibration: { metersPerPixel: 0.01, unit: "m" },
  surfaces: { walls: preset("plaster"), floor: { ...preset("wood"), color: "#c99d78" }, rooms: [] },
  walls: [[210,100,790,100], [790,100,790,600,"window"], [790,600,210,600,"door"], [210,600,210,100,"window"]]
    .map(([x,y,u,v,kind]) => ({
      x1: x/1000, y1: y/700, x2: u/1000, y2: v/700, thickness: 0.02, height: 0.265,
      ...(kind && { opening: { kind, center: 0.5, width: kind === "door" ? 0.16 : 0.4 } }),
    })),
}
const kitchenPlan = { ...kitchenRoom, furniture: placement(kitchenTool(null, 200, "island"),
  { x: 0.5, y: 245/700 }, { plan: kitchenRoom, walls: kitchenRoom.walls, items: [] }).pieces
  .map(item => item.kind === "island" ? { ...item, y: 430/700, finish: "wood", color: "#ba865a" } : item) }

const bathroomHouse = {
  ...kitchenHouse, calibration: { metersPerPixel: 0.0125, unit: "m" },
  walls: openingPlan.walls.map(wall => ({ ...wall, height: 0.21 })),
  surfaces: { walls: preset("plaster"), floor: preset("wood"), rooms: [] },
}
const bathroomPlan = {
  ...bathroomHouse,
  surfaces: { ...bathroomHouse.surfaces, rooms: [
    { x: 0.73, y: 0.72, finish: { ...preset("tile"), color: bathStyles.lagoon.color, size: 60 } },
  ] },
  furniture: [...bathroomHouse.furniture, ...[
    ["vanity",610,408.4], ["toilet",692,414.8], ["shower",770,424.4],
    ["tub",859,505,90], ["towels",779,574,180], ["linen",597,587.6,180],
  ].map(([kind,x,y,rotation = 0]) => ({ ...newItem(kind), metal: "brass", x: x/1000, y: y/700, scale: 160, rotation }))],
}
const bathView = { x: 352, z: 282, heading: 0, pitch: -0.32 }

const interiorsHouse = {
  ...bathroomPlan,
  furniture: [
    ...bathroomPlan.furniture.slice(bathroomHouse.furniture.length),
    ...[
      ["rug",304,239], ["lounge",304,136], ["ottoman",355.2,200], ["lowTable",269,245],
      ["reading",461,260,90], ["floorLamp",429,132], ["bookshelf",164,110], ["media",305,411,180],
      ["queen",729,180], ["nightstand",635,115], ["nightstand",823,115], ["bench",729,297],
      ["wardrobe",812,348,180], ["dresser",609,354,180],
    ].map(([kind,x,y,rotation = 0]) => ({ ...newItem(kind), x: x/1000, y: y/700, scale: 160, rotation })),
  ],
}
const roomViews = {
  bedroom: { x: 353, z: 174, heading: 0.1, pitch: -0.34 },
  living: { x: 160, z: 175, heading: -0.06, pitch: -0.36 },
}
const eveningViews = {
  bedroom: { ...roomViews.bedroom, pitch: -0.23 },
  living: { x:149, z:186, heading:0.008, pitch:-0.05 },
}

const eveningHouse = {
  ...interiorsHouse,
  lighting: interiorsHouse.furniture.reduce((settings, piece, i) =>
    hasLamp(piece) ? connectLamp(settings,interiorsHouse.furniture,i) : settings,
  { ...defaultLighting, mode:"night", lights:[
    { ...newLight(0.30,0.35), kind:"chandelier", brightness:65 },
    { ...newLight(0.73,0.14), kind:"strip", wall:1, t:0.5, side:1, tone:"neutral", brightness:55 },
    { ...newLight(0.535,0.48), kind:"sconce", wall:7, t:0.83, side:1, brightness:65 },
  ] }),
}

const decorHouse = {
  ...interiorsHouse,
  furniture: [
    ...interiorsHouse.furniture.map(piece => ["lounge","ottoman"].includes(piece.kind)
      ? { ...piece,y:piece.y+20/700 } : piece),
    ...[
      ["curtains",0,0.5,1], ["curtains",2,0.5,1], ["landscapeArt",1,0.51,1],
      ["mirror",7,0.79,1], ["arches",6,0.82,1], ["mirror",7,0.22,-1],
    ].map(([kind,wall,t,side]) => fitDecor({ ...newItem(kind),scale:160,
      ...(kind === "landscapeArt" && {elevation:73}) },interiorsHouse,interiorsHouse.walls,{wall,t,side})),
    ...[["treePot",496,151],["snakePlant",593,300],["floorVase",848,282]]
      .map(([kind,x,y]) => ({ ...newItem(kind), x:x/1000, y:y/700, scale:160 })),
  ],
}
const textureHouse = {
  ...decorHouse,
  surfaces: { walls:preset("plaster"),floor:{ ...preset("herringbone"),rotation:45,size:135 },
    rooms:[
      { x:0.73, y:0.28, finish:{ ...preset("marble"),rotation:90,gloss:75 } },
      { x:0.73, y:0.71, finish:{ ...preset("floral"),size:115 } },
    ] },
}
const wallpaperHouse = {
  ...textureHouse,
  walls: textureHouse.walls.map((wall,i) => {
    if (i === 1) return { ...wall, sideA:{ ...preset("fan"), size:145 } }
    if (i === 7) return { ...wall, sideA:preset("slats"), sideB:preset("stripes") }
    if (i === 0 || i === 6) return { ...wall, sideA:preset("stripes") }
    return wall
  }),
}
const decorViews = {
  living:{ x:157,z:183,heading:0.025,pitch:-0.2 },
  bedroom:{ x:353,z:174,heading:0.1,pitch:-0.15 },
}

function Editor({ plan, demo, walkDemo, tourDemo, collection }) {
  const evening = plan === eveningHouse
  const decorated = plan === decorHouse
  const interiorDemo = plan === interiorsHouse || evening || decorated
  const bathDemo = plan === bathroomPlan || plan === bathroomHouse
  const kitchenDemo = plan === kitchenPlan || plan === kitchenRoom || plan === kitchenHouse
  const showOpenings = plan === openingPlan && !walkDemo
  const multi = plan === multiPlan
  const [walking, setWalking] = useState(walkDemo || tourDemo)
  const [touring, setTouring] = useState(tourDemo)
  const capture = useRef(null)
  const exitWalk = useCallback(() => {
    capture.current?.recording?.stop()
    setTouring(false)
    setWalking(false)
  }, [])
  const initial = useMemo(() => startBuilding(plan), [plan])
  const [history, dispatch] = useReducer(editBuilding, initial)
  const { levels, active, blueprint } = history
  const [overview, setOverview] = useState(plan === buildingPlan)
  const [gap, setGap] = useState(55)
  const [roofGap, setRoofGap] = useState(0)
  const [arrival, setArrival] = useState(interiorDemo && walkDemo ? (decorated ? decorViews : evening ? eveningViews : roomViews)[collection] :
    plan === bathroomPlan && walkDemo ? bathView : null)
  const below = levels[active - 1]?.stair, lowerWalls = levels[active - 1]?.walls
  const flights = useMemo(() => linkedFlights(plan, active, below, lowerWalls, history.stair, history.walls),
    [plan, active, below, lowerWalls, history.stair, history.walls])
  const [editing, setEditing] = useState(plan === kitchenRoom || bathDemo && !walkDemo || (!plan.levels && !plan.lighting && !plan.surfaces && (demo || !plan.previewPng)))
  const [draw, setDraw] = useState(false)
  const [snapping, setSnapping] = useState(true)
  const [source, setSource] = useState(true)
  const [selected, setSelected] = useState(showOpenings || multi ? 5 : null)
  const [pickedSlot, setPickedSlot] = useState(multi ? 1 : null)
  const scale = history.calibration
  const [panel, setPanel] = useState(decorated ? "decor" : evening ? "lights" : interiorDemo ? collection : bathDemo ? "bathroom" : kitchenDemo ? "kitchen" : plan === labelPlan ? "rooms" : plan.yard ? "yard" : plan.roof ? "roof" : plan.levels ? "floors" : plan.lighting ? "lights" : plan === openingPlan || multi ? "walls" :
    plan.surfaces ? "materials" : scale ? "measure" : initial.furniture.length ? "furniture" : "walls")
  const exterior = (panel === "roof" || panel === "yard") && !walking && !editing
  const landscaping = exterior && panel === "yard"
  const roofRooms = useMemo(() => exterior ? levels.map(level => planRooms(level.walls, plan)) : null,
    [exterior, levels, plan])
  const stacked = exterior || (overview && levels.length > 1 && panel === "floors" && !walking && !editing)
  const yardEditor = useYard(history, dispatch, plan, roofRooms?.[0]?.rooms ?? empty)
  const cancelYard = yardEditor.cancel
  const walkSite = useMemo(() => walking && history.yard !== defaultYard ? {
    yard: history.yard, elevation: levels.slice(0, active).reduce((total, floor) => total + levelRise(floor), 0),
  } : null, [walking, history.yard, levels, active])
  const lightingPanel = panel === "lights" && !walking
  const { lighting } = history
  const [lightIndex, setLightIndex] = useState(0)
  const [lightPlacement, setLightPlacement] = useState(null)
  const activeLight = Math.min(lightIndex, lighting.lights.length - 1)
  function chooseLight(index) {
    setLightIndex(index)
    setLightPlacement(null)
  }
  function changeLight(settings, gesture) {
    dispatch({ lighting: settings, gesture })
  }
  function pickLight(index, x, y, mount) {
    if (index !== null) return chooseLight(index)
    if (!lightPlacement) return
    const adding = lightPlacement !== "move"
    const next = placeLight(lighting, adding ? "add" : activeLight, x, y, mount)
    if (next === lighting) return
    changeLight(next)
    if (adding) setLightIndex(next.lights.length - 1)
    else chooseLight(activeLight)
  }
  const measuring = panel === "measure"
  const painting = !walking && panel === "materials"
  const [surface, setSurface] = useState(plan === wallpaperHouse ? "wall:1:sideA" : "floor")
  const { surfaces } = history
  const [lengths, setLengths] = useState(true)
  const [areas, setAreas] = useState(true)
  const detect = measuring && !!scale
  const naming = panel === "rooms"
  const [showNames, setShowNames] = useState(() => plan === labelPlan || levels.some(f => f.roomNames.length))
  const [pickedRoom, setPickedRoom] = useState(0)
  const bathroom = panel === "bathroom"
  const interior = panel === "bedroom" || panel === "living"
  const furnishing = panel === "furniture" || interior || panel === "decor"
  const needRooms = interior || bathroom || naming || showNames || walking || lightingPanel || detect || painting || !!surfaces.floor || surfaces.rooms.length > 0
  const result = useMemo(() => roofRooms ? roofRooms[active] : needRooms ? planRooms(history.walls, plan) : null,
    [roofRooms, active, needRooms, history.walls, plan])
  const rooms = result?.rooms ?? empty
  const names = history.roomNames
  const needLabels = showNames || naming || measuring || painting
  const labels = useMemo(() => needLabels && rooms.length ? roomLabels(rooms, history.furniture, names, plan, scale) : empty,
    [needLabels, rooms, history.furniture, names, plan, scale])
  const roomIndex = labels[pickedRoom] ? pickedRoom : 0
  const tags = useMemo(() => showNames && labels.length && !measuring && !lightPlacement && !walking
    ? { rows: labels, active: naming ? roomIndex : -1, pick: naming ? setPickedRoom : null } : null,
    [showNames, labels, measuring, lightPlacement, walking, naming, roomIndex])
  const byRoom = useMemo(() => locateFinishes(rooms, surfaces, plan), [rooms, surfaces, plan])
  const [kind, id] = surface.split(":")
  const target = kind === "wall" && !history.walls[id] ? "walls" : kind === "room" && !rooms[id] ? "floor" : surface
  const pickSurface = useCallback((index, x, y, side) => {
    if (index !== undefined) return setSurface("wall:" + index + (side ? ":" + side : ""))
    const room = roomAt(rooms, x * plan.imageWidth, y * plan.imageHeight)
    setSurface(room === -1 ? "floor" : "room:" + room)
  }, [rooms, plan])
  const enclosed = !!rooms.length && !result.open && rooms.length <= roomLimit && !!surfaces.floor
  const materials = useMemo(() => ({ surfaces, rooms, byRoom, enclosed,
    target: painting ? target : null, onPick: painting ? pickSurface : null,
  }), [surfaces, rooms, byRoom, enclosed, painting, target, pickSurface])
  function changeFinish(finish, all = false, gesture) {
    const destination = all ? target.startsWith("wall") ? "walls" : "floor" : target
    const edit = paint(destination, finish, { walls: history.walls, surfaces, rooms, plan }, all)
    if (edit) dispatch({ ...edit, gesture })
    if (all) setSurface(destination)
  }
  const [trace, setTrace] = useState(null)
  const draft = trace && outlineRoom(trace, plan)
  const traced = useMemo(() => history.outlines.map(points => outlineRoom(points, plan)), [history.outlines, plan])
  function finishArea() {
    if (!draft) return
    dispatch({ outlines: [...history.outlines, trace] })
    setTrace(null)
    setAreas(true)
  }
  const [activeItem, setActiveItem] = useState(null)
  const [inspecting, setInspecting] = useState(showOpenings)
  const [placing, setPlacing] = useState(null)
  const [itemPreview, setItemPreview] = useState(null)
  const modular = panel === "kitchen"
  const items = itemPreview ? history.furniture.map((item, i) => i === activeItem ? itemPreview : item) : history.furniture
  const [preview, setPreview] = useState(null)
  const walls = preview ?? history.walls
  const renderedLights = useMemo(() => mountedLights(lighting,plan,walls,items),[lighting,plan,walls,items])
  const slot = Math.min(pickedSlot ?? 0, wallOpenings(walls[selected]).length - 1)
  const activeSlot = panel === "walls" && slot >= 0 ? slot : null

  const select = useCallback((index, openingSlot = null) => {
    setLightPlacement(null)
    setPickedSlot(openingSlot)
    setTrace(null)
    setInspecting(false)
    setPlacing(null)
    setActiveItem(null)
    if (index !== null) setPanel(current => current === "measure" ? current : "walls")
    setSelected(index)
    setDraw(false)
  }, [])

  const selectItem = useCallback((index, category) => {
    setOverview(false)
    setLightPlacement(null)
    setTrace(null)
    if (index === null) setInspecting(false)
    const piece = history.furniture[index]
    setPanel(current => category ?? (piece ? itemCategory(piece.kind)
      : ["kitchen","bathroom","bedroom","living","decor"].includes(current) ? current : "furniture"))
    setSelected(null)
    setDraw(false)
    setPlacing(null)
    setActiveItem(index)
  }, [history.furniture])

  function linkLamp(item) {
    const found = lighting.lights.findIndex(light => light.item === item)
    if (found < 0) {
      const next = connectLamp(lighting,history.furniture,item)
      if (next === lighting) return
      changeLight(next)
    }
    select(null)
    setPanel("lights")
    setEditing(false)
    chooseLight(found < 0 ? lighting.lights.length : found)
  }

  function floorAction(action) {
    setPickedRoom(0)
    cancelYard()
    select(null)
    setArrival(null)
    setPreview(null)
    setItemPreview(null)
    setSurface("floor")
    chooseLight(0)
    setPanel(naming && action.type === "switch" ? "rooms" : "floors")
    setOverview(false)
    if (action.type === "blank" || action.type === "importBlueprint") setEditing(true)
    if (action.type === "importBlueprint") setSource(true)
    if (action.type === "duplicate") setEditing(false)
    dispatch(action)
  }
  const travel = useCallback((from, index) => {
    setArrival(from)
    dispatch({ type: "switch", index })
  }, [])
  function viewBuilding(enabled) {
    select(null)
    setPanel("floors")
    setEditing(false)
    setOverview(enabled)
  }

  function beginPlacement(item) {
    selectItem(null)
    if (item) setEditing(true)
    setPlacing(item)
  }

  function addItem(pieces) {
    if (history.furniture.length + pieces.length > itemLimit) return
    dispatch({ furniture: [...history.furniture, ...pieces] })
    selectItem(pieces.length === 1 ? history.furniture.length : null)
  }

  function applyFinish({ color, finish, worktop }) {
    dispatch({ furniture: history.furniture.map(piece => catalog[piece.kind].kitchen && piece.kind !== "fridge"
      ? { ...piece, color, finish, worktop } : piece) })
  }
  const fixture = (bathroom || interior) && items[activeItem]
  const furnitureRoom = fixture ? roomAt(rooms, fixture.x * plan.imageWidth, fixture.y * plan.imageHeight) : -1
  function coordinate(palette) {
    dispatch({ furniture: coordinateRoom(history.furniture, fixture, rooms, plan, palette) })
    setInspecting(false)
    setEditing(false)
  }
  function decorate(style) {
    const edit = styleBathroom(style, furnitureRoom, { furniture: history.furniture, surfaces, rooms, plan })
    if (edit) {
      setInspecting(false)
      setEditing(false)
      dispatch(edit)
    }
  }
  const warning = (modular || bathroom || interior || panel === "decor") && items[activeItem] && !itemPreview
    ? placement(items[activeItem], items[activeItem], { plan, walls, items, flights }, activeItem).error : null

  const changeItem = useCallback((item, gesture) => {
    const next = item.anchor ? fitDecor(item,plan,history.walls) : placeItem(plan, item, item)
    if (!next) return
    if (item.anchor && item.scale !== history.furniture[activeItem]?.scale &&
        placement(next,next,{ plan,walls:history.walls,items:history.furniture },activeItem).error) return
    dispatch({ furniture: history.furniture.map((piece, i) => i === activeItem ? next : piece), gesture })
  }, [activeItem, history.furniture, history.walls, plan])

  const removeItem = useCallback(() => {
    dispatch({ furniture: history.furniture.filter((_, i) => i !== activeItem) })
    selectItem(null)
  }, [activeItem, history.furniture, selectItem])

  function commit(items, index = null, openingSlot = null) {
    dispatch({ walls: items })
    select(index, openingSlot)
  }

  const removeOpening = useCallback(() => {
    if (slot < 0) return
    const list = wallOpenings(history.walls[selected]).filter((_, i) => i !== slot)
    dispatch({ walls: history.walls.map((wall, i) => i === selected ? withOpenings(wall, list) : wall) })
    setPickedSlot(list.length ? Math.min(slot, list.length - 1) : null)
    if (!list.length) setInspecting(false)
  }, [history.walls, selected, slot])

  function remove() {
    if (selected !== null) commit(walls.filter((_, i) => i !== selected))
  }

  const step = useCallback(type => {
    const next = type === "undo" ? history.past.at(-1) : history.future[0]
    if (!next) return
    cancelYard()
    dispatch({ type })
    if (next.active !== history.active || next.levels.length !== history.levels.length || next.blueprint !== history.blueprint) {
      setPanel("floors")
      setOverview(false)
      setPreview(null)
      setItemPreview(null)
      select(null)
      return
    }
    if (selected !== null && next.walls.length === history.walls.length) {
      const count = wallOpenings(next.walls[selected]).length
      if (!count) setInspecting(false)
      setPickedSlot(current => count && current !== null ? Math.min(current, count - 1) : null)
      return
    }
    select(null)
  }, [history, selected, select, cancelYard, setPreview, setItemPreview])

  useEffect(() => {
    function shortcut(e) {
      if (e.target.closest?.("dialog")) return
      if (lightPlacement && e.key === "Escape") {
        setLightPlacement(null)
        return
      }
      if (walking) {
        if (e.key === "Escape") exitWalk()
        return
      }
      if (preview || itemPreview || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      const key = e.key.toLowerCase()
      if (trace) {
        if (key === "escape") setTrace(null)
        if ((e.ctrlKey || e.metaKey) && key === "z") {
          e.preventDefault()
          setTrace(trace.slice(0, -1))
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) {
        e.preventDefault()
        const type = key === "y" || e.shiftKey ? "redo" : "undo"
        return step(type)
      } else if (key === "delete" && activeItem !== null) {
        return removeItem()
      } else if (key === "r" && !e.ctrlKey && !e.metaKey && !e.altKey && (placing || activeItem !== null)) {
        const item = placing ?? history.furniture[activeItem]
        if (mountedKind(item.kind)) return
        const rotated = { ...item, rotation: (item.rotation + 90) % 360 }
        if (placing) setPlacing(rotated)
        else changeItem(rotated)
        return
      } else if (key === "delete" && selected !== null && !measuring) {
        if (e.repeat) return
        if (activeSlot !== null) return removeOpening()
        dispatch({ walls: history.walls.filter((_, i) => i !== selected) })
      } else if (key !== "escape") return
      select(null)
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [selected, select, history, preview, activeItem, placing, itemPreview, changeItem, removeItem, measuring, trace, step,
    walking, exitWalk, activeSlot, removeOpening, lightPlacement])

  function download() {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(saveBuilding(plan, history))
    link.download = "Floor-plan.bluaxoon.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }

  function enterWalk(guided = false) {
    cancelYard()
    select(null)
    setOverview(false)
    setArrival(plan === wallpaperHouse && !active ? decorViews.bedroom :
      plan === textureHouse && !active ? { x:225,z:265,heading:-0.35,pitch:-0.55 } :
      decorated && panel === "decor" && !active ? decorViews[collection] :
      evening && lightingPanel && !active ? eveningViews[collection] :
      interiorDemo && interior && !active ? roomViews[panel] :
      (bathDemo || interiorDemo) && bathroom && !active ? bathView : null)
    setEditing(false)
    setPreview(null)
    setItemPreview(null)
    setTouring(guided)
    setWalking(true)
  }

  return (
    <div className={"floor-result floor-editor" + (walking ? " walking" : editing ? " editing" : "")}>
      <aside className="floor-details">
        <div className="sidebar-header"><DraftingCompass/><h1>Floor plan</h1><span>{walls.length} walls</span></div>
        <div className="floor-scene">
          <FloorPreview mode={touring ? "Tour" : walking ? "Walk" : landscaping ? "Exterior" : exterior ? "Roof" : stacked ? "Building" : "Floor"}
            back={walking ? exitWalk : stacked ? () => viewBuilding(false) : null}>
          {stacked ? <BuildingPreview plan={plan} levels={levels} gap={landscaping ? 0 : exterior ? roofGap : gap}
              editor={landscaping ? yardEditor : null} facade={history.yard.facade}
              roomResults={roofRooms} roof={exterior ? history.roof : undefined}/>
          : <FloorPlanViewer capture={capture} walls={walls} imageWidth={plan.imageWidth} imageHeight={plan.imageHeight}
            tour={touring ? { active, explore: point => { setArrival(point); setTouring(false) } } : null}
            tags={!editing && !inspecting && !preview ? tags : null} walkLabels={showNames ? labels : null}
            flights={flights} levels={levels} travel={travel} arrival={arrival} ceilingFinish={history.roof.ceiling}
            selected={selected} activeSlot={activeSlot} onSelect={select} furniture={items} activeItem={activeItem} onItem={selectItem}
            inspecting={inspecting} materials={materials} walking={walking} scale={scale}
            walkDemo={plan === buildingPlan ? "stairs" : walkDemo && !bathDemo && !interiorDemo ? "door" : null}
            walkSite={walkSite} lighting={renderedLights} selectedLight={lightingPanel ? activeLight : null}
            onLightPick={lightingPanel ? pickLight : null} placement={lightingPanel ? lightPlacement : null}
            finishPlacement={() => setLightPlacement(null)}/>}
          </FloorPreview>
          {editing && <span className="live-3d">Live 3D</span>}
        </div>
        <div className="level-switch">
          <select aria-label="Current floor" value={active} onChange={e => floorAction({ type: "switch", index: Number(e.target.value) })}>
            {levels.map((_, i) => <option key={i} value={i}>Floor {i + 1} of {levels.length}</option>)}
          </select>
          <button aria-pressed={panel === "floors"} onClick={() => {
            select(null)
            setPanel(panel === "floors" ? "walls" : "floors")
            setOverview(false)
          }}><Layers/>Floors</button>
        </div>
        <div className="level-switch exterior-switch">
          <button aria-pressed={naming} onClick={() => {
            select(null)
            cancelYard()
            setOverview(false)
            setPanel("rooms")
            setShowNames(true)
          }}><Tags/>Rooms</button>
          <button aria-pressed={exterior && !landscaping} onClick={() => {
            select(null)
            cancelYard()
            setEditing(false)
            setOverview(false)
            setPanel(panel === "roof" ? "walls" : "roof")
          }}><House/>Roof</button>
          <button aria-pressed={landscaping} onClick={() => {
            select(null)
            cancelYard()
            setEditing(false)
            setOverview(false)
            setPanel(landscaping ? "walls" : "yard")
          }}><Trees/>Exterior</button>
        </div>
        {!stacked && <div className="floor-tabs">
          <button aria-pressed={panel === "walls"} onClick={() => { select(selected); setPanel("walls") }}><PencilLine/>Walls</button>
          <button aria-pressed={furnishing} onClick={() => selectItem(null, furnishing ? panel : "furniture")}><Sofa/>Furniture</button>
          <button aria-pressed={modular} onClick={() => selectItem(null, "kitchen")}><CookingPot/>Kitchen</button>
          <button aria-pressed={bathroom} onClick={() => selectItem(null, "bathroom")}><Bath/>Bathroom</button>
          <button aria-pressed={measuring} onClick={() => {
            select(selected ?? (walls.length ? 0 : null))
            setPanel("measure")
            setEditing(true)
          }}><Ruler/>Measure</button>
          <button aria-pressed={painting} onClick={() => {
            if (selected !== null) setSurface("wall:" + selected)
            select(null)
            setPanel("materials")
            setEditing(false)
          }}><PaintRoller/>Materials</button>
          <button aria-pressed={lightingPanel} onClick={() => {
            select(null)
            setPanel("lights")
            setEditing(false)
          }}><Lightbulb/>Lights</button>
        </div>}
        {!editing && !inspecting && panel === "walls" && blueprint?.previewPng && <figure>
          <figcaption>Original detection</figcaption>
          <img src={`data:image/png;base64,${blueprint.previewPng}`} alt="Original blue wall detections"/>
        </figure>}
        {naming ? <RoomPanel key={active} rows={labels} active={roomIndex} pick={setPickedRoom} show={showNames}
          toggle={() => setShowNames(!showNames)} scale={scale} result={result} names={names}
          rename={value => dispatch({ roomNames: renameRoom(names, labels[roomIndex], plan, value) })}
          clearHidden={() => dispatch({ roomNames: labels.flatMap(row => row.pins) })}/>
          : landscaping ? <YardPanel editor={yardEditor}/>
          : exterior ? <RoofPanel levels={levels} results={roofRooms} settings={history.roof}
          dispatch={dispatch} gap={roofGap} setGap={setRoofGap}/>
          : panel === "floors" ? <FloorPanel {...{ plan, history, dispatch, gap, setGap, stacked }} act={floorAction} setView={viewBuilding}/>
          : lightingPanel ? <FloorLightingPanel lighting={lighting} plan={plan} rooms={rooms} active={activeLight}
          items={items} linkLamp={linkLamp} mounted={renderedLights.lights}
          choose={chooseLight} change={changeLight} placing={lightPlacement} place={setLightPlacement}/>
          : painting ? <SurfacePanel key={active} {...{ walls, materials, scale, editing, labels, plan }} setTarget={setSurface} change={changeFinish}/>
          : measuring ? <MeasurePanel {...{ walls, plan, selected, select, scale, result, demo, labels }}
          traced={traced} removeArea={i => dispatch({ outlines: history.outlines.filter((_, j) => i !== j) })}
          apply={calibration => { setTrace(null); dispatch({ calibration }) }}/>
          : furnishing || modular || bathroom ? <FurniturePanel plan={plan} scale={scale} items={items} active={activeItem} select={selectItem} placing={placing}
          {...{ walls, modular, bathroom, applyFinish, warning }}
          linkLamp={linkLamp} lampLinked={lighting.lights.some(light => light.item === activeItem)}
          lightFull={lighting.lights.length >= lightLimit}
          category={panel} coordinate={interior && furnitureRoom >= 0 ? coordinate : null}
          decorate={bathroom && furnitureRoom >= 0 && (surfaces.rooms.length < roomLimit || byRoom.has(furnitureRoom)) ? decorate : null}
          inspecting={inspecting} inspect={() => { setEditing(false); setInspecting(!inspecting) }}
          onPlace={beginPlacement} change={changeItem} remove={removeItem} editing={editing}/>
          : <WallSettings plan={plan} scale={scale} walls={walls} selected={selected} remove={remove}
            slot={slot} chooseSlot={setPickedSlot} removeOpening={removeOpening}
            inspecting={inspecting} inspect={() => { setPickedSlot(slot); setEditing(false); setInspecting(!inspecting) }}
            select={i => {
              if (!inspecting || !wallOpenings(walls[i]).length) return select(i)
              setSelected(i)
              setPickedSlot(0)
            }}
            change={(wall, gesture) => {
              dispatch({ walls: walls.map((item, i) => i === selected ? wall : item), gesture })
            }}/>}
        <div className="tool-group plan-options">
          <h2>Drawing</h2>
          {editing && !painting && blueprint && <label>
            <input type="checkbox" checked={source} onChange={e => setSource(e.target.checked)}/>Show blueprint
          </label>}
          <p>{scale ? dimension(plan.imageWidth, scale) + " × " + dimension(plan.imageHeight, scale)
            : plan.imageWidth + " × " + plan.imageHeight + " px · Relative scale"}<br/>Wall heights are estimates.</p>
          <button onClick={() => floorAction({ type: "restore", initial })}
            disabled={levels === initial.levels && scale === initial.calibration && history.roof === initial.roof && history.yard === initial.yard}><RotateCcw/>
            {levels.length > 1 ? "Reset building" : "Reset layout"}</button>
          <button onClick={download} disabled={!!trace}><Download/>Save plan</button>
          <p>Save before leaving. The plan includes all floors, furniture, finishes, lighting and small copies of imported textures. Blueprint images stay out of the file.</p>
        </div>
        <Link className="secondary-btn" to="/floor-upload"><FilePlus2/>New floor plan</Link>
      </aside>
      <section className="plan-stage" aria-label="Floor plan workspace">
        <WalkRecorder capture={capture} walking={walking} touring={touring}/>
        {walking && <>
          <button className="exit-walk" onClick={exitWalk}><Box/>{touring ? "Exit tour" : "Exit walk"}</button>
          {!touring && <WalkLighting lighting={lighting} change={changeLight}/>}
          {!touring && levels.length > 1 && <select className="walk-floors" aria-label="Walk on floor" value={active}
            onChange={e => travel(null, Number(e.target.value))}>
            {levels.map((_, i) => <option key={i} value={i}>Floor {i + 1}</option>)}
          </select>}
        </>}
        <div className="plan-bar">
          <div className="plan-switch">
            <button aria-pressed={editing} onClick={() => {
              setOverview(false)
              if (exterior) setPanel("walls")
              if (lightingPanel) { setLightPlacement(null); setPanel("walls") }
              setInspecting(false)
              setEditing(true)
            }}><DraftingCompass/>Edit 2D</button>
            <button aria-pressed={!editing && !stacked && !inspecting && !lightPlacement} onClick={() => {
              setOverview(false)
              if (exterior) setPanel("walls")
              setLightPlacement(null)
              setTrace(null)
              setInspecting(false)
              setDraw(false); setPlacing(null); setItemPreview(null); setPreview(null); setEditing(false)
            }}><Box/>3D view</button>
            <button onClick={() => enterWalk()} title="First-person walkthrough"><Footprints/>Walk</button>
            <button onClick={() => enterWalk(true)} title="Guided house tour"><Play/>Tour</button>
          </div>
          <div className="plan-history">
            <button disabled={trace ? !trace.length : !history.past.length} aria-label="Undo" title="Undo"
              onClick={() => trace ? setTrace(trace.slice(0, -1)) : step("undo")}><Undo2/></button>
            <button disabled={!!trace || !history.future.length} aria-label="Redo" title="Redo" onClick={() => step("redo")}><Redo2/></button>
          </div>
        </div>
        {landscaping && yardEditor.placing && <div className="yard-hint" role="status">
          {yardEditor.error || "Tap the ground to place " + plants[yardEditor.placing.kind].label.toLowerCase()}
          <button onClick={cancelYard}>Cancel</button>
        </div>}
        {inspecting && <button className="exit-inspection" onClick={() => setInspecting(false)}>
          <Box/>Back to plan
        </button>}
        {editing && <>
          {painting ? null : trace ? <div className="plan-tools trace-tools">
            <span>{trace.length} / {cornerLimit}</span>
            <button aria-pressed={snapping} onClick={() => setSnapping(!snapping)}>Snap</button>
            <button onClick={finishArea} disabled={!draft}>Finish area</button>
            <button onClick={() => setTrace(null)}>Cancel</button>
          </div> : measuring ? scale && <div className="plan-tools measure-tools">
            <button aria-pressed={lengths} onClick={() => setLengths(!lengths)}><Ruler/>Wall lengths</button>
            <button aria-pressed={areas} onClick={() => setAreas(!areas)}>Room areas</button>
            <button disabled={traced.length >= outlineLimit} onClick={() => {
              select(null)
              setTrace([])
            }}><PencilLine/>Trace area</button>
          </div> : <div className="plan-tools">
            <button aria-pressed={!draw && !placing} onClick={() => { setDraw(false); setPlacing(null) }}><MousePointer2/>Select</button>
            <button aria-pressed={draw} disabled={walls.length >= wallLimit}
              onClick={() => { select(null); setPanel("walls"); setDraw(true) }}><PencilLine/>Draw wall</button>
            <button aria-pressed={snapping} title="Snap to walls and move joined corners"
              onClick={() => setSnapping(!snapping)}><Magnet/>Snap</button>
          </div>}
          <PlanBoard key={active} plan={plan} walls={walls} selected={selected} select={select} activeSlot={activeSlot} draw={draw}
            tags={!draw && !placing && !preview && !itemPreview ? tags : null}
            referenceWalls={history.walls}
            flights={flights} editStair={() => { select(null); setPanel("floors") }}
            moveStair={(stair, gesture) => dispatch({ stair, gesture })}
            measuring={measuring} scale={scale} rooms={detect && areas ? result?.rooms : null} lengths={lengths}
            materials={painting ? materials : null}
            traced={detect && areas ? traced : []} trace={trace} finishArea={finishArea}
            addPoint={p => { if (trace.length < cornerLimit) setTrace([...trace, p]) }}
            furniture={{ items, placing, active: activeItem, select: selectItem, add: addItem,
              change: changeItem, preview: setItemPreview }}
            snapping={snapping} showSource={source} blueprint={blueprint} preview={setPreview} commit={commit}/>
          <p className="plan-hint">{naming ? "Choose a room label to rename it. Zoom in to see more detail."
            : painting ? "Select a wall or floor to change its finish. See textures in 3D view."
            : trace ? trace.length >= 3 && !draft ? "Undo the last point. Use distinct corners without crossing edges."
            : draft ? dimension(draft.area, scale, 2) + " · Add corners or finish the area."
            : "Tap at least three corners around a room. Turn off Snap to trace freely."
            : measuring ? scale ? "Select a wall to check its length. Switch to Walls to edit."
            : "Select a wall and enter its known length to set the scale."
            : placing?.preset ? "Tap a clear spot to add your kitchen · R to rotate · Esc to cancel"
            : mountedKind(placing?.kind) ? "Tap beside a " + mountedKind(placing.kind) + " · Esc to cancel"
            : !placing && items[activeItem]?.anchor ? "Drag to reposition · Delete to remove"
            : placing ? "Place " + (placing.layout ? allLayouts[placing.layout].label + (modular ? " kitchen" : "") : catalog[placing.kind].label.toLowerCase()) + " · R to rotate · Esc to cancel"
            : activeItem !== null ? "Drag to move · R to rotate · Delete to remove"
            : bathroom ? "Choose a fixture or layout. Orange arrows show the front."
            : modular ? "Choose a layout or drag a unit. Orange arrows show the front."
            : furnishing ? "Choose furniture to place or drag a piece to move it."
            : draw ? snapping ? "Drag to draw. Green guides show alignment, parallel walls and right angles."
            : "Drag to draw freely. Turn on Snap for alignment guides." : selected === null
            ? "Select a wall or drag empty space to pan when zoomed in."
            : activeSlot !== null ? "Drag the opening along its wall · Delete removes this opening"
            : "Drag a wall or its endpoints. Turn off Snap to detach corners."}</p>
        </>}
      </section>
    </div>
  )
}

export default function FloorView() {
  const { plan } = useOutletContext()
  const [params] = useSearchParams()
  const sample = params.get("sample")
  const demo = sample === "wallpapers" ? wallpaperHouse : sample === "textures" ? textureHouse :
    ["decor","decor-living","decor-bedroom"].includes(sample) ? decorHouse :
    ["evening","evening-walk","evening-bedroom"].includes(sample) ? eveningHouse :
    ["interiors","bedroom","living"].includes(sample) ? interiorsHouse :
    sample === "bathroom" || sample === "bathroom-walk" ? bathroomPlan : sample === "bathroom-empty" ? bathroomHouse :
    sample === "kitchen-house" ? kitchenHouse : sample === "kitchen" ? kitchenPlan : sample === "kitchen-empty" ? kitchenRoom :
    sample === "tour" || sample === "rooms" ? labelPlan : sample === "exterior" ? exteriorPlan : sample === "roof" ? roofPlan : sample === "building" || sample === "stairs" || sample === "record" ? buildingPlan : sample === "lighting" ? lightingPlan : sample === "multiple" ? multiPlan : sample === "openings" || sample === "walk" ? openingPlan : sample === "studio" ? samplePlan :
    sample === "furnished" ? furnishedPlan : sample === "materials" ? styledPlan : null
  if (!demo && !plan) return <Navigate to="/floor-upload" replace/>
  return <Editor key={demo ? sample : "plan"} plan={demo ?? plan} demo={!!demo} tourDemo={sample === "tour"}
    collection={["living","evening","evening-walk","decor","decor-living"].includes(sample) ? "living" : "bedroom"}
    walkDemo={["walk","stairs","record","bathroom-walk","bedroom","living","evening-walk","evening-bedroom","decor-living","decor-bedroom"].includes(sample)}/>
}
