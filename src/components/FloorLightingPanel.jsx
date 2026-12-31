import { useRef } from "react"
import { Lightbulb, LightbulbOff, Moon, Move, Plus, RotateCcw, Sun, Sunset, Trash2 } from "lucide-react"
import DisplaySlider from "./DisplaySlider"
import { defaultLighting, modes, tones, roomLights, lightLimit } from "./floorLighting"

const icons = { day: <Sun/>, dusk: <Sunset/>, night: <Moon/> }
const label = name => name[0].toUpperCase() + name.slice(1)

export function WalkLighting({ lighting, change }) {
  const { mode, enabled, lights } = lighting
  const next = modes[(modes.indexOf(mode) + 1) % modes.length]
  return <div className="walk-lighting">
    <button title={"Switch to " + next} aria-label={label(mode) + ". Switch to " + next}
      onClick={() => change({ ...lighting, mode: next })}>{icons[mode]}{label(mode)}</button>
    {!!lights.length && <button aria-pressed={enabled} title="Interior lights" aria-label="Interior lights"
      onClick={() => change({ ...lighting, enabled: !enabled })}>{enabled ? <Lightbulb/> : <LightbulbOff/>}</button>}
  </div>
}

export default function FloorLightingPanel({ lighting, change, plan, rooms, active, choose, placing, place }) {
  const { mode, enabled, lights } = lighting
  const current = lights[active]
  const gesture = useRef(null)
  const patch = value => change({ ...lighting, ...value }, gesture.current)
  const edit = value => patch({ lights: lights.map((light, i) => i === active ? { ...light, ...value } : light) })
  const automatic = roomLights(rooms, plan, lights)
  return <div className="tool-group floor-lighting" onPointerDown={event => {
    if (event.target.type === "range") gesture.current = Symbol()
  }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
    <h2>Time of day</h2>
    <div className="toggle-row sky-options" role="group" aria-label="Time of day">
      {modes.map(key => <button key={key} className={"sky-" + key} aria-pressed={key === mode}
        onClick={() => patch({ mode: key })}>{icons[key]}{label(key)}</button>)}
    </div>
    <DisplaySlider label={mode === "night" ? "Moon direction" : "Sun direction"}
      value={lighting.direction} max={360} unit="°" onChange={direction => patch({ direction })}/>
    <div className="lamp-heading">
      <h2>Interior · {lights.length}/{lightLimit}</h2>
      <button disabled={!lights.length} aria-pressed={enabled && !!lights.length} aria-label="Interior lights"
        onClick={() => patch({ enabled: !enabled })}>
        {enabled && lights.length ? <><Lightbulb/>On</> : <><LightbulbOff/>Off</>}
      </button>
    </div>
    <div className="toggle-row">
      <button disabled={lights.length >= lightLimit && placing !== "add"} aria-pressed={placing === "add"}
        onClick={() => place(placing === "add" ? null : "add")}>{placing === "add" ? "Done adding" : <><Plus/>Add light</>}</button>
      <button disabled={!automatic.length} title="Add a light to each room without one" onClick={() => {
        patch({ lights: [...lights, ...automatic], enabled: true })
        choose(lights.length)
      }}>Light rooms</button>
    </div>
    <p role="status">{lights.length >= lightLimit && placing !== "move" ? "Six lights placed. Remove one to add another." :
      placing === "add" ? "Tap each spot in the top view. Done or Esc returns to 3D." :
      placing === "move" ? "Tap a new spot in the top view. Esc cancels." :
      current ? "Select a ceiling light in 3D or choose one below." :
      automatic.length ? "Light rooms adds a ceiling light to each detected room, starting with the largest." :
      "Add lights manually. Automatic placement needs closed rooms."}</p>
    {current && <>
      <div className="opening-picker">
        <select aria-label="Selected light" value={active} onChange={event => choose(Number(event.target.value))}>
          {lights.map((light, index) => <option value={index} key={index}>
            Light {index + 1} · {label(light.tone)} · {light.on ? light.brightness + "%" : "Off"}
          </option>)}
        </select>
        <button title="Remove light" aria-label="Remove light" onClick={() => {
          patch({ lights: lights.filter((_, i) => i !== active) })
          choose(Math.max(0, active - 1))
        }}><Trash2/></button>
      </div>
      <div className="toggle-row" role="group" aria-label="Selected light power">
        <button aria-pressed={current.on} onClick={() => edit({ on: true })}>On</button>
        <button aria-pressed={!current.on} onClick={() => edit({ on: false })}>Off</button>
        <button aria-pressed={placing === "move"} onClick={() => place(placing === "move" ? null : "move")}>
          <Move/>Move
        </button>
      </div>
      <div className="toggle-row lamp-tones" role="group" aria-label="Color temperature">
        {Object.entries(tones).map(([tone, color]) => <button key={tone} aria-pressed={current.tone === tone}
          onClick={() => edit({ tone })}><span style={{ backgroundColor: color }}/>{label(tone)}</button>)}
      </div>
      <DisplaySlider label="Brightness" min={1} max={150} value={current.brightness}
        onChange={brightness => edit({ brightness })}/>
      {!enabled && <p>Interior lights are off. Turn them on above to preview changes.</p>}
    </>}
    <button disabled={lighting === defaultLighting && !placing} onClick={() => {
      change(defaultLighting)
      choose(0)
    }}><RotateCcw/>Reset lighting</button>
  </div>
}
