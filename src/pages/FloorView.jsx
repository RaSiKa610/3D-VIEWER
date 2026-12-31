import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { Link, Navigate, useOutletContext, useSearchParams } from "react-router-dom"
import { Box, Download, DraftingCompass, FilePlus2, Magnet, MousePointer2, PencilLine,
  Redo2, RotateCcw, Trash2, Undo2 } from "lucide-react"
import FloorPlanViewer from "../components/FloorPlanViewer"
import PlanBoard from "../components/PlanBoard"
import DisplaySlider from "../components/DisplaySlider"
import { defaultHeight, editHistory, samplePlan, saveFloorPlan, startHistory, wallLength, wallLimit } from "../components/floorEditing"
import "./floorEditor.css"

function WallSettings({ plan, walls, selected, select, change, remove }) {
  const wall = walls[selected]
  const size = Math.max(plan.imageWidth, plan.imageHeight)
  const gesture = useRef(null)
  const patch = value => change({ ...wall, ...value }, gesture.current)
  const opening = wall?.opening
  return (
    <div className="tool-group wall-settings" onPointerDown={e => {
      if (e.target.type === "range") gesture.current = Symbol()
    }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
      <h2>Wall properties</h2>
      <select aria-label="Selected wall" value={selected ?? ""}
        onChange={event => select(event.target.value === "" ? null : Number(event.target.value))}>
        <option value="">Select a wall</option>
        {walls.map((item, i) => <option value={i} key={i}>Wall {i + 1} · {Math.round(wallLength(item, plan))} px</option>)}
      </select>
      {wall ? <>
        <DisplaySlider label="Thickness" unit=" px" min={1} max={Math.ceil(size * Math.max(0.07, wall.thickness))}
          value={Math.max(1, Math.round(wall.thickness * size))} onChange={value => patch({ thickness: value / size })}/>
        <DisplaySlider label="Height" unit=" px" min={Math.max(1, Math.ceil(size * 0.01))}
          max={Math.ceil(size * Math.max(0.2, wall.height ?? defaultHeight))}
          value={Math.round((wall.height ?? defaultHeight) * size)} onChange={value => patch({ height: value / size })}/>
        <div className="toggle-row" role="group" aria-label="Opening">
          {["solid", "door", "window"].map(kind => (
            <button key={kind} aria-pressed={(opening?.kind ?? "solid") === kind} onClick={() => {
              if ((opening?.kind ?? "solid") === kind) return
              patch({ opening: kind === "solid" ? undefined : { center: 0.5, width: 0.3, ...opening, kind } })
            }}>{kind[0].toUpperCase() + kind.slice(1)}</button>
          ))}
        </div>
        {opening && <>
          <DisplaySlider label="Opening width" min={5} max={90} value={Math.round(opening.width * 100)}
            onChange={value => patch({ opening: { ...opening, width: value / 100,
              center: Math.max(value / 200, Math.min(1 - value / 200, opening.center)) } })}/>
          <DisplaySlider label="Opening position" min={Math.ceil(opening.width * 50)}
            max={100 - Math.ceil(opening.width * 50)} value={Math.round(opening.center * 100)}
            onChange={value => patch({ opening: { ...opening, center: value / 100 } })}/>
        </>}
        <button className="remove-wall" onClick={remove}><Trash2/>Delete wall</button>
      </> : <p>Select a wall in either view to change its height, thickness or opening.</p>}
    </div>
  )
}

function Editor({ plan, demo }) {
  const [editing, setEditing] = useState(demo || !plan.previewPng)
  const [draw, setDraw] = useState(false)
  const [snapping, setSnapping] = useState(true)
  const [source, setSource] = useState(true)
  const [selected, setSelected] = useState(null)
  const [history, dispatch] = useReducer(editHistory, plan.walls, startHistory)
  const [preview, setPreview] = useState(null)
  const walls = preview ?? history.walls

  const select = useCallback(index => {
    setSelected(index)
    setDraw(false)
  }, [])

  function commit(items, index = null, gesture) {
    dispatch({ walls: items, gesture })
    select(index)
  }

  function remove() {
    if (selected !== null) commit(walls.filter((_, i) => i !== selected))
  }

  function step(type) {
    dispatch({ type })
    select(null)
  }

  useEffect(() => {
    function shortcut(e) {
      if (preview || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) {
        e.preventDefault()
        const type = key === "y" || e.shiftKey ? "redo" : "undo"
        dispatch({ type })
      } else if (key === "delete" && selected !== null) {
        dispatch({ walls: history.walls.filter((_, i) => i !== selected) })
      } else if (key !== "escape") return
      setSelected(null)
      setDraw(false)
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [selected, history.walls, preview])

  function download() {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(saveFloorPlan(plan, walls))
    link.download = "Floor-plan.bluaxoon.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }

  return (
    <div className={"floor-result floor-editor" + (editing ? " editing" : "")}>
      <aside className="floor-details">
        <div className="sidebar-header"><DraftingCompass/><h1>Floor plan</h1><span>{walls.length} walls</span></div>
        <div className="floor-scene">
          <FloorPlanViewer walls={walls} imageWidth={plan.imageWidth} imageHeight={plan.imageHeight}
            selected={selected} onSelect={select}/>
          {editing && <span className="live-3d">Live 3D</span>}
        </div>
        {!editing && plan.previewPng && <figure>
          <figcaption>Original detection</figcaption>
          <img src={`data:image/png;base64,${plan.previewPng}`} alt="Original blue wall detections"/>
        </figure>}
        <WallSettings plan={plan} walls={walls} selected={selected} select={select} remove={remove}
          change={(wall, gesture) => commit(walls.map((item, i) => i === selected ? wall : item), selected, gesture)}/>
        <div className="tool-group plan-options">
          <h2>Drawing</h2>
          {editing && plan.source && <label>
            <input type="checkbox" checked={source} onChange={e => setSource(e.target.checked)}/>Show blueprint
          </label>}
          <p>{plan.imageWidth} × {plan.imageHeight} px · Relative scale<br/>Wall heights are estimates.</p>
          <button onClick={() => commit(plan.walls)} disabled={walls === plan.walls}><RotateCcw/>Reset layout</button>
          <button onClick={download}><Download/>Save plan</button>
          <p>Save a copy before leaving. The JSON includes walls and openings only.</p>
        </div>
        <Link className="secondary-btn" to="/floor-upload"><FilePlus2/>New floor plan</Link>
      </aside>
      <section className="plan-stage" aria-label="Floor plan workspace">
        <div className="plan-bar">
          <div className="plan-switch">
            <button aria-pressed={editing} onClick={() => setEditing(true)}><DraftingCompass/>Edit 2D</button>
            <button aria-pressed={!editing} onClick={() => { setDraw(false); setPreview(null); setEditing(false) }}><Box/>3D view</button>
          </div>
          <div className="plan-history">
            <button disabled={!history.past.length} aria-label="Undo" title="Undo" onClick={() => step("undo")}><Undo2/></button>
            <button disabled={!history.future.length} aria-label="Redo" title="Redo" onClick={() => step("redo")}><Redo2/></button>
          </div>
        </div>
        {editing && <>
          <div className="plan-tools">
            <button aria-pressed={!draw} onClick={() => setDraw(false)}><MousePointer2/>Select</button>
            <button aria-pressed={draw} disabled={walls.length >= wallLimit}
              onClick={() => { setSelected(null); setDraw(true) }}><PencilLine/>Draw wall</button>
            <button aria-pressed={snapping} title="Snap to walls and move joined corners"
              onClick={() => setSnapping(!snapping)}><Magnet/>Snap</button>
          </div>
          <PlanBoard plan={plan} walls={walls} selected={selected} select={select} draw={draw}
            snapping={snapping} showSource={source} preview={setPreview} commit={commit}/>
          <p className="plan-hint">{draw ? "Drag to draw a wall." : selected === null
            ? "Select a wall or drag empty space to pan when zoomed in."
            : "Drag a wall or its endpoints. Turn off Snap to detach corners."}</p>
        </>}
      </section>
    </div>
  )
}

export default function FloorView() {
  const { plan } = useOutletContext()
  const [params] = useSearchParams()
  const demo = params.get("sample") === "studio"
  if (!demo && !plan) return <Navigate to="/floor-upload" replace/>
  return <Editor key={demo ? "sample" : "plan"} plan={demo ? samplePlan : plan} demo={demo}/>
}
