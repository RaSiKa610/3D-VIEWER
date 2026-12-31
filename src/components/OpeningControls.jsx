import { Scan } from "lucide-react"
import DisplaySlider from "./DisplaySlider"
import { frameColors, openingOptions, styles } from "./openingOptions"

export default function OpeningControls({ opening, update, inspect, inspecting }) {
  const options = openingOptions(opening)
  const door = opening.kind === "door"
  const patch = edit => update({ ...opening, details: { ...options, ...edit } })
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
      <DisplaySlider label="Opening width" min={5} max={90} value={Math.round(opening.width * 100)}
        onChange={value => update({ ...opening, width: value / 100,
          center: Math.max(value / 200, Math.min(1 - value / 200, opening.center)) })}/>
      <DisplaySlider label="Opening position" min={Math.ceil(opening.width * 50)}
        max={100 - Math.ceil(opening.width * 50)} value={Math.round(opening.center * 100)}
        onChange={value => update({ ...opening, center: value / 100 })}/>
    </div>
  )
}
