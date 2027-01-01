import { useRef } from "react"
import { RotateCw } from "lucide-react"
import { roofColors, ceilingColors } from "./roofSettings"
import DisplaySlider from "./DisplaySlider"

function Finishes({ palette, value, change }) {
  return <div className="toggle-row cover-colors">
    {Object.entries(palette).map(([name, color]) => <button key={name} aria-pressed={value === name}
      onClick={() => change(name)}><span style={{ background: color }}/>{name}</button>)}
  </div>
}

export default function RoofPanel({ levels, results, settings, dispatch, gap, setGap }) {
  const gesture = useRef(null)
  const { style, finish, pitch, rotate, ceiling } = settings
  const top = levels.length
  const missing = [], estimates = [], partial = []
  results.forEach((result, i) => {
    if (levels[i].walls.length < 3) missing.push(i + 1)
    else if (!result?.rooms.length) estimates.push(i + 1)
    else if (result.open) partial.push(i + 1)
  })
  const change = patch => dispatch({ roof: { ...settings, ...patch }, gesture: gesture.current })
  return <div className="tool-group roof-panel" onPointerDown={e => {
    if (e.target.type === "range") gesture.current = Symbol()
  }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
    <h2>Roof · Floor {top}</h2>
    <div className="toggle-row" role="group" aria-label="Roof style">
      {["flat", "gable", "hip", "none"].map(name => <button key={name} aria-pressed={style === name}
        onClick={() => change({ style: name })}>{name}</button>)}
    </div>
    {style !== "none" && <>
      {style !== "flat" && <DisplaySlider label="Pitch" value={pitch} min={5} max={45} unit="°"
        onChange={pitch => change({ pitch })}/>}
      {style === "gable" && <button aria-pressed={rotate} onClick={() => change({ rotate: !rotate })}>
        <RotateCw/>Rotate ridge 90°</button>}
      <Finishes palette={roofColors} value={finish} change={finish => change({ finish })}/>
    </>}
    <h2>Ceilings · All floors</h2>
    <Finishes palette={{ ...ceilingColors, off: "transparent" }} value={ceiling} change={ceiling => change({ ceiling })}/>
    <p>Choose None for the roof to see the top ceiling. Use Walk to look up inside each room.</p>
    {top > 1 && <DisplaySlider label="Separate floors" value={gap} onChange={setGap}/>}
    {!!missing.length && <p role="alert">Add at least three walls to cover floor {missing.join(", ")}.</p>}
    {!!estimates.length && <p role="alert">Estimated rectangle on floor {estimates.join(", ")}. Close gaps between walls for a precise outline.</p>}
    {!!partial.length && <p role="alert">Open walls on floor {partial.join(", ")}. Only enclosed rooms are covered.</p>}
    <p>Roof and ceiling heights follow the tallest wall on each floor. Switch to 3D view for an open interior.</p>
  </div>
}
