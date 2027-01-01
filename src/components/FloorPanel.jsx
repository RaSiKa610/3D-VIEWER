import { useRef, useState } from "react"
import { Box, Copy, Layers, Plus, RotateCw, Trash2, Upload } from "lucide-react"
import BlueprintImport from "./BlueprintImport"
import { floorLimit } from "./building"
import { constrainStair, stairColors, stairConflict, stairFootprint, suggestStair } from "./stairs"
import DisplaySlider from "./DisplaySlider"
import { dimension } from "./planMeasurements"

export default function FloorPanel({ plan, history, act, dispatch, gap, setGap, stacked, setView }) {
  const gesture = useRef(null)
  const [upload, setUpload] = useState(null)
  const { levels, active, stair, calibration } = history
  const full = levels.length >= floorLimit
  const upstairs = active < levels.length - 1
  const down = levels[active - 1]?.stair
  const warning = stair && stairConflict(stair, plan, levels, active)
  const footprint = stair && stairFootprint(stair, plan)
  function patch(value) {
    dispatch({ stair: constrainStair({ ...stair, ...value }, plan), gesture: gesture.current })
  }
  return <div className="tool-group floor-panel" onPointerDown={e => {
    if (e.target.type === "range") gesture.current = Symbol()
  }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
    <h2>Building · {levels.length}/{floorLimit} floors</h2>
    {levels.length > 1 && <>
      <div className="toggle-row">
        <button aria-pressed={!stacked} onClick={() => setView(false)}><Box/>Floor {active + 1}</button>
        <button aria-pressed={stacked} onClick={() => setView(true)}><Layers/>Building</button>
      </div>
      {stacked && <>
        <DisplaySlider label="Separate floors" value={gap} onChange={setGap}/>
        <p>Set separation to zero to see the floors joined. Select Floor {active + 1} to edit its rooms and stairs.</p>
        <button onClick={() => setView(false)}>Edit Floor {active + 1}</button>
      </>}
    </>}
    <button className="upload-level" disabled={full} onClick={() => setUpload(levels.length)}>
      <Upload/>Add floor from blueprint
    </button>
    <button onClick={() => setUpload(active)}><Upload/>Upload for Floor {active + 1}</button>
    {history.blueprint && <p className="blueprint-name">Floor {active + 1} · {history.blueprint.source.name}</p>}
    {upload !== null && <BlueprintImport plan={plan} levels={levels} index={upload} close={() => setUpload(null)}
      apply={action => { setUpload(null); act(action) }}/>}
    <div className="toggle-row">
      <button disabled={full} onClick={() => act({ type: "blank" })}><Plus/>Blank floor</button>
      <button disabled={full} onClick={() => act({ type: "duplicate" })}><Copy/>Duplicate</button>
    </div>
    <p>{full ? "This building has reached its floor limit." : "New floors go on top. All floors share one drawing scale."}</p>
    {!stacked && <>
    {active > 0 && <button className="remove-floor" onClick={() => act({ type: "removeFloor" })}>
      <Trash2/>Remove Floor {active + 1}
    </button>}
    <h2>Staircases</h2>
    {down && <button onClick={() => act({ type: "switch", index: active - 1 })}>Edit stairs from Floor {active}</button>}
    {!upstairs ? <p>Add a floor above this one to connect it with stairs.</p> :
      !stair ? <button onClick={() => dispatch({ stair: suggestStair(plan, levels, active) })}>
        <Plus/>Add stairs to Floor {active + 2}
      </button> : <>
        <p>Floor {active + 1} → Floor {active + 2} · Drag in Edit 2D or use the sliders.</p>
        {warning && <p role="alert">{warning}</p>}
        <button onClick={() => patch({ rotation: (stair.rotation + 90) % 360 })}><RotateCw/>Rotate 90°</button>
        <DisplaySlider label="Horizontal position" value={Math.round(stair.x * 100)} onChange={x => patch({ x: x / 100 })}/>
        <DisplaySlider label="Vertical position" value={Math.round(stair.y * 100)} onChange={y => patch({ y: y / 100 })}/>
        <DisplaySlider label="Run" min={10} max={40} value={stair.run} unit="" onChange={run => patch({ run })}/>
        <DisplaySlider label="Width" min={4} max={14} value={stair.width} unit="" onChange={width => patch({ width })}/>
        <DisplaySlider label="Steps" min={8} max={24} value={stair.steps} unit="" onChange={steps => patch({ steps })}/>
        <p>{dimension(footprint.run / footprint.unit, calibration)} × {dimension(footprint.width / footprint.unit, calibration)}</p>
        <div className="toggle-row" role="group" aria-label="Stair finish">
          {Object.keys(stairColors).map(finish => <button key={finish} aria-pressed={stair.finish === finish}
            onClick={() => patch({ finish })}>{finish[0].toUpperCase() + finish.slice(1)}</button>)}
        </div>
        <button className="remove-floor" onClick={() => dispatch({ stair: null })}><Trash2/>Remove staircase</button>
      </>}
    </>}
  </div>
}
