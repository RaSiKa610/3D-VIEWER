import { Scan } from "lucide-react"
import DisplaySlider from "./DisplaySlider"
import { frameColors, openingOptions, styles } from "./openingOptions"
import { fitOpening } from "./wallOpenings"

export default function OpeningControls({ opening, update, inspect, inspecting, space = { left: 0, right: 1, width: 1 } }) {
  const options = openingOptions(opening)
  const door = opening.kind === "door"
  const patch = edit => update({ ...opening, details: { ...options, ...edit } })
  const resize = edit => update(fitOpening({ ...opening, ...edit }, space))
  const maxWidth = Math.min(90, Math.round(space.width * 100))
  const min = Math.round((space.left + opening.width / 2) * 100)
  const max = Math.round((space.right - opening.width / 2) * 100)
  return (
    <div className="opening-settings">
      <div className="toggle-row" role="group" aria-label={door ? "Door style" : "Window style"}>
        {Object.entries(styles[opening.kind]).map(([style, label]) => (
          <button key={style} aria-pressed={options.style === style} onClick={() => patch({ style })}>{label}</button>
        ))}
      </div>
      <button className="inspect-piece" aria-pressed={inspecting} onClick={inspect}>
        <Scan/>{inspecting ? "Return to layout" : "Inspect in 3D"}
      </button>
      <DisplaySlider label="Opening width" min={5} max={maxWidth} disabled={maxWidth <= 5}
        value={Math.round(opening.width * 100)} onChange={value => resize({ width: value / 100 })}/>
      <DisplaySlider label="Opening position" min={min} max={max} disabled={max <= min}
        value={Math.round(opening.center * 100)} onChange={value => resize({ center: value / 100 })}/>
      <div className="frame-finishes" role="group" aria-label="Frame finish">
        {Object.entries(frameColors).map(([name, color]) => (
          <button key={name} aria-pressed={options.finish === name} onClick={() => patch({ finish: name })}>
            <span style={{ backgroundColor: color }}/>{name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </div>
      {door ? <>
        <DisplaySlider label="Door angle" unit="°" max={90} value={options.angle}
          onChange={angle => patch({ angle })}/>
        <div className="toggle-row">
          <button onClick={() => patch({ angle: options.angle ? 0 : 90 })}>{options.angle ? "Close door" : "Open door"}</button>
          <button onClick={() => patch({ side: options.side === "front" ? "back" : "front" })}>Flip swing</button>
        </div>
        <div className="toggle-row" role="group" aria-label="Hinge side">
          {["left", "right"].map(hinge => (
            <button key={hinge} aria-pressed={options.hinge === hinge} onClick={() => patch({ hinge })}>
              {hinge === "left" ? "Left hinge" : "Right hinge"}
            </button>
          ))}
        </div>
        <p>Opens toward the {options.side} of the wall. Hinge sides follow the wall’s drawing direction.</p>
      </> : <>
        {options.style === "sliding" && <DisplaySlider label="Slide open" value={options.slide}
          onChange={slide => patch({ slide })}/>}
        <DisplaySlider label="Sill height" min={10} max={60} value={options.sill} onChange={sill => patch({ sill })}/>
      </>}
      <DisplaySlider label="Opening top" min={70} max={95} value={options.top} onChange={top => patch({ top })}/>
    </div>
  )
}
