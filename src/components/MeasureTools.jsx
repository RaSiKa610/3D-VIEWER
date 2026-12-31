import { useLayoutEffect, useRef } from "react"
import { Ruler, DraftingCompass, Undo2, Trash2, Box, Scan, Layers } from "lucide-react"
import { formatLength, metersPerUnit } from "./measurements"
import { hasSourceUnits } from "./modelFormats"

const modes = [
  ["distance", "Distance", <Ruler/>], ["angle", "Angle", <DraftingCompass/>],
  ["area", "Area", <Scan/>], ["volume", "Volume", <Box/>],
]

function SurfaceResult({ surface, model, measure, setMeasure, cut }) {
  const { visible, mesh, scope, label, name, warning } = surface
  const multiple = visible.length > 1
  return (
    <div className="surface-result">
      <span>{name}</span>
      <strong>{label}</strong>
      {multiple && visible.length <= 500 ? (
        <select aria-label="Measurement scope" value={mesh ? mesh.id : ""}
          onChange={e => setMeasure({ ...measure, mesh: visible.find(m => m.id === Number(e.target.value)) ?? null })}>
          <option value="">All visible parts ({visible.length})</option>
          {visible.map((part, index) => (
            <option key={part.id} value={part.id}>{index + 1} · {model.labels.get(part)}</option>
          ))}
        </select>
      ) : <b>{scope}</b>}
      {warning && <p className="surface-warning">{warning}</p>}
      {multiple && <p>Pick a part on the model to measure it. Pick it again for the total.</p>}
      {cut && <p>Measures full parts on both sides of the cut.</p>}
      {((!mesh && multiple) || (mesh || visible[0])?.isInstancedMesh) &&
        <p>Overlapping parts count separately.</p>}
    </div>
  )
}

export function MeasureSettings({ measure, setMeasure, format, size, units, setUnits, snap, setSnap, surface, model, cut }) {
  const options = Object.keys(metersPerUnit).map(unit => <option key={unit}>{unit}</option>)
  const panel = useRef(null)
  useLayoutEffect(() => {
    panel.current.scrollIntoView({ block: "start" })
  }, [])
  return (
    <div className="tool-group measure-settings" ref={panel}>
      <div className="measure-modes" role="group" aria-label="Measurement type">
        {modes.map(([mode, title, icon]) => (
          <button key={mode} aria-pressed={measure.mode === mode}
            onClick={() => { if (measure.mode !== mode) setMeasure({ mode, points: [], mesh: measure.mesh ?? null }) }}>
            {icon}{title}
          </button>
        ))}
      </div>
      {surface ? <SurfaceResult surface={surface} model={model} measure={measure} setMeasure={setMeasure} cut={cut}/>
        : <label className="snap-option">
          <input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)}/>
          Snap to nearest vertex
        </label>}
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

export function MeasureGuide({ measure, setMeasure, label, surface }) {
  const { mode, points, repeated } = measure
  if (surface) {
    return (
      <div className="measure-guide surface-guide">
        <div role="status">
          {surface.name} <strong>{surface.label}</strong>
          <span title={surface.warning || surface.scope}>{surface.warning || surface.scope}</span>
        </div>
        {surface.mesh && <button title="Measure all visible parts" aria-label="Measure all visible parts"
          onClick={() => setMeasure({ mode, points: [], mesh: null })}><Layers/></button>}
      </div>
    )
  }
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
