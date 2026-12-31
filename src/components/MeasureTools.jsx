import { Ruler, DraftingCompass, Undo2, Trash2 } from "lucide-react"
import { formatLength, metersPerUnit } from "./measurements"
import { hasSourceUnits } from "./modelFormats"

export function MeasureSettings({ measure, setMeasure, format, size, units, setUnits, snap, setSnap }) {
  const options = Object.keys(metersPerUnit).map(unit => <option key={unit}>{unit}</option>)
  return (
    <div className="tool-group measure-settings">
      <div className="toggle-row">
        {["distance", "angle"].map(mode => (
          <button key={mode} aria-pressed={measure.mode === mode}
            onClick={() => { if (measure.mode !== mode) setMeasure({ mode, points: [] }) }}>
            {mode === "distance" ? <><Ruler/>Distance</> : <><DraftingCompass/>Angle</>}
          </button>
        ))}
      </div>
      <label className="snap-option">
        <input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)}/>
        Snap to nearest vertex
      </label>
      {hasSourceUnits(format) && (
        <label className="light-select">{format.toUpperCase()} file unit
          <select value={units.source} onChange={e => setUnits({ source: e.target.value, display: e.target.value })}>
            <option value="">Unknown</option>
            {options}
          </select>
        </label>
      )}
      {units.source && (
        <label className="light-select">Show in
          <select value={units.display} onChange={e => setUnits({ ...units, display: e.target.value })}>
            {options}
          </select>
        </label>
      )}
      <p>Model bounds · X × Y × Z
        <b>{size.map(n => formatLength(n, units)).join(" × ")} {units.display || "model units"}</b>
      </p>
    </div>
  )
}

export function MeasureGuide({ measure, setMeasure, label }) {
  const { mode, points, repeated } = measure
  const prompts = mode === "distance"
    ? ["Pick a start point on the model", "Pick the end point"]
    : ["Pick the first point on the model", "Pick the vertex of the angle", "Pick the final point"]
  return (
    <div className="measure-guide">
      <div role="status">
        {label ? <><strong>{label}</strong> Pick a point to start again</>
          : repeated ? "Pick a different point" : prompts[points.length]}
      </div>
      <button aria-label="Undo last point" title="Undo last point" disabled={!points.length}
        onClick={() => setMeasure({ mode, points: points.slice(0, -1) })}><Undo2/></button>
      <button aria-label="Clear measurement" title="Clear measurement" disabled={!points.length}
        onClick={() => setMeasure({ mode, points: [] })}><Trash2/></button>
    </div>
  )
}
