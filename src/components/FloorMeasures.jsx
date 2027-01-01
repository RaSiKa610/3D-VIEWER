import { useState } from "react"
import { Check, Ruler, X } from "lucide-react"
import { wallLength } from "./floorEditing"
import { wallOpenings } from "./wallOpenings"
import { calibrate, dimension, furniturePercent, furnitureSize, measured } from "./planMeasurements"

function openingLabel(wall) {
  const list = wallOpenings(wall)
  if (list.length > 1) return " · " + list.length + " openings"
  return list.length ? " · " + (list[0].kind === "door" ? "Door" : "Window") : ""
}

export function WallPicker({ walls, plan, selected, select, scale, showOpenings }) {
  return <select aria-label="Selected wall" value={selected ?? ""}
    onChange={event => select(event.target.value === "" ? null : Number(event.target.value))}>
    <option value="">Select a wall</option>
    {walls.map((item, i) => <option value={i} key={i}>
      Wall {i + 1}{showOpenings && openingLabel(item)} · {dimension(wallLength(item, plan), scale)}
    </option>)}
  </select>
}

function ReferenceLength({ pixels, unit, scale, apply }) {
  const [value, setValue] = useState("")
  const next = calibrate(pixels, Number(value), unit)
  return <form className="dimension-form" onSubmit={e => {
    e.preventDefault()
    if (!next) return
    apply(next)
    setValue("")
  }}>
    <label>Known wall length ({unit})
      <input type="number" inputMode="decimal" min="0" step="any" required
        placeholder={scale ? String(Number(measured(pixels, scale).toFixed(4))) : "Enter length"}
        value={value} onChange={e => setValue(e.target.value)}/>
    </label>
    <button disabled={!next}><Check/>{scale ? "Update" : "Set scale"}</button>
    {value && !next && <p role="alert">Enter a positive length within the supported scale.</p>}
  </form>
}

export function MeasurePanel({ walls, plan, selected, select, scale, apply, result, demo, traced, removeArea, labels }) {
  const [initialUnit, setInitialUnit] = useState("m")
  const unit = scale?.unit ?? initialUnit
  const wall = walls[selected]
  return <div className="tool-group measurements">
    <div className="measure-heading">
      <h2>Plan scale</h2>
      <div className="toggle-row" role="group" aria-label="Measurement units">
        {["m", "ft"].map(u => <button key={u} aria-pressed={u === unit} onClick={() => {
          if (unit === u) return
          setInitialUnit(u)
          if (scale) apply({ ...scale, unit: u })
        }}>{u === "m" ? "Meters" : "Feet"}</button>)}
      </div>
    </div>
    <WallPicker {...{ walls, plan, selected, select, scale }}/>
    {wall ? <ReferenceLength key={selected + unit} pixels={wallLength(wall, plan)} unit={unit} scale={scale} apply={apply}/>
      : <p>{walls.length ? "Select a wall on the drawing or from the list." : "Draw a wall first to set the scale."}</p>}
    {!scale ? <p>Use the full length between the wall’s endpoints, including any opening.
      {demo && " For this sample, try " + (unit === "m" ? "4.5 m" : "14.764 ft") + " for Wall 1."}</p> : <>
      <div className="scale-line"><span>100 px = {dimension(100, scale)}</span>
        <button onClick={() => apply(null)}>Clear scale</button></div>
      <div className="room-total"><h2>Enclosed area</h2>
        <strong>{result?.rooms.length ? dimension(result.total, scale, 2) : "—"}</strong></div>
      {result?.rooms.length > 0 && <ol className="room-list">
        {result.rooms.map((room, i) => <li key={i}><span>{labels[i].name}</span>
          <b>{dimension(room.area, scale, 2)}</b></li>)}
      </ol>}
      {!result ? <p role="status">Too many crossings for room detection. Wall measurements still work.</p>
        : (!result.rooms.length || result.open) && <p role="status">Open outlines don’t count. Use Trace area in 2D or connect the gaps in Walls.</p>}
      <p>Areas use wall centerlines and include part of the wall thickness. Doors and windows keep rooms enclosed.</p>
      {traced.length > 0 && <>
        <h2>Traced areas</h2>
        <ol className="room-list">
          {traced.map((room, i) => <li key={i}>Trace {i + 1}
            <b>{dimension(room.area, scale, 2)}</b>
            <button aria-label={"Remove trace " + (i + 1)} onClick={() => removeArea(i)}><X/></button>
          </li>)}
        </ol>
        <p>Traces stay fixed when walls move and are excluded from the automatic total.</p>
      </>}
    </>}
  </div>
}

export function FurnitureDimensions({ plan, item, scale, resize }) {
  const [field, setField] = useState("width")
  const [value, setValue] = useState("")
  const size = furnitureSize(plan, item)
  const base = measured(furnitureSize(plan, { ...item, scale: 100 })[field], scale)
  const percent = furniturePercent(Number(value), base)
  return <div className="measured-piece">
    <p>Width × depth × height ({scale.unit})</p>
    <strong>{Object.values(size).map(n => measured(n, scale).toFixed(3)).join(" × ")}</strong>
    <form className="dimension-form" onSubmit={e => {
      e.preventDefault()
      if (percent === null) return
      resize(percent)
      setValue("")
    }}>
      <select aria-label="Furniture dimension" value={field} onChange={e => {
        setField(e.target.value)
        setValue("")
      }}>
        <option value="width">Width</option><option value="depth">Depth</option><option value="height">Height</option>
      </select>
      <input type="number" aria-label={"New " + field + " (" + scale.unit + ")"} min="0" step="any" inputMode="decimal"
        placeholder={measured(size[field], scale).toFixed(3)} required value={value} onChange={e => setValue(e.target.value)}/>
      <button aria-label="Apply dimension" title="Apply dimension" disabled={percent === null}><Ruler/></button>
    </form>
    {value && percent === null ? <p role="alert">Use {(base / 4).toFixed(4)}–{(base * 2).toFixed(4)} {scale.unit} (25–200%).</p>
      : <p>All dimensions resize proportionally.</p>}
  </div>
}
