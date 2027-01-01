import { useRef, useState } from "react"
import { Lightbulb, LightbulbOff, Moon, Move, Plus, RotateCcw, Sun, Sunset, Trash2 } from "lucide-react"
import DisplaySlider from "./DisplaySlider"
import { defaultLighting, modes, tones, roomLights, lightLimit, hasLamp, fixtureNames, wallLight } from "./floorLighting"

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

function lampName(item, index) {
  return (item.kind === "nightstand" ? "Bedside lamp" : "Floor lamp") + " · #" + (index+1)
}

function FixtureIcon({ kind }) {
  return <svg viewBox="0 0 54 32" aria-hidden="true" className="fixture-icon" fill="none">
    {kind === "ceiling" ? <>
      <ellipse cx="27" cy="14" rx="17" ry="7" fill="#be936a"/>
      <ellipse cx="27" cy="17" rx="14" ry="5.5" fill="#ffe8b6"/>
    </> : kind === "chandelier" ? <>
      <path d="M22 2h10M27 2v16m-14 0h28" stroke="#dbab76" strokeWidth="2"/>
      <ellipse cx="27" cy="18" rx="17" ry="7" stroke="#dbab76" strokeWidth="2"/>
      {[[10,18],[18,12],[36,12],[44,18],[21,25],[33,25]].map(([x,y]) =>
        <circle key={x} cx={x} cy={y} r="3.6" fill="#ffedc4"/>)}
    </> : kind === "sconce" ? <>
      <rect x="19" y="3" width="16" height="26" rx="3" fill="#ab774b"/>
      <rect x="23" y="6" width="8" height="20" rx="3" fill="#ffedc4"/>
    </> : <path d="M7 23L47 9" stroke="#ffedc4" strokeWidth="4" strokeLinecap="round"/>}
  </svg>
}

export default function FloorLightingPanel({ lighting, change, plan, rooms, active, choose, placing, place,
  items = [], linkLamp, mounted = lighting.lights }) {
  const { mode, enabled, lights } = lighting
  const current = lights[active]
  const [kind,setKind] = useState("ceiling")
  const adding = !!placing && placing !== "move"
  const full = lights.length >= lightLimit
  const available = items.flatMap((item,i) => hasLamp(item) && !lights.some(l => l.item === i) ? [i] : [])
  const gesture = useRef(null)
  const patch = value => change({ ...lighting, ...value }, gesture.current)
  const edit = value => patch({ lights: lights.map((light, i) => i === active ? { ...light, ...value } : light) })
  const automatic = roomLights(rooms, plan, mounted)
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
    {(!full || adding) && <>
    <div className="fixture-types" role="group" aria-label="Fixture type">
      {Object.entries(fixtureNames).map(([id,name]) => <button key={id} aria-pressed={kind === id}
        onClick={() => { setKind(id); if (adding) place(id) }}><FixtureIcon kind={id}/>{name}</button>)}
    </div>
    <div className="toggle-row">
      <button aria-pressed={adding} onClick={() => place(adding ? null : kind)}>{adding ? "Done adding" : <><Plus/>Add light</>}</button>
      <button disabled={!automatic.length} title="Add a ceiling light to each room without a light" onClick={() => {
        patch({ lights: [...lights, ...automatic], enabled: true })
        choose(lights.length)
      }}>Light rooms</button>
    </div>
    {!!available.length && <select aria-label="Turn on a furniture lamp" value="" onChange={e => linkLamp(Number(e.target.value))}>
      <option value="" disabled>Turn on a furniture lamp…</option>
      {available.map(i => <option key={i} value={i}>{lampName(items[i],i)}</option>)}
    </select>}
    </>}
    <p role="status">{full && placing !== "move" ? "Six lights in use. Remove a light to free a slot." :
      wallLight(placing === "move" ? current?.kind : kind) && (placing || !full) ? "Tap near the inside face of a clear wall. Avoid doors and windows." :
      adding ? "Tap each spot in the top view. Done or Esc returns to 3D." :
      placing === "move" ? "Tap a new spot in the top view. Esc cancels." :
      current ? "Select a light in 3D or choose one below." :
      automatic.length ? "Light rooms adds a ceiling light to each detected room, starting with the largest." :
      "Add lights manually. Automatic placement needs closed rooms."}</p>
    {current && <>
      <div className="opening-picker">
        <select aria-label="Selected light" value={active} onChange={event => choose(Number(event.target.value))}>
          {lights.map((light, index) => <option value={index} key={index}>
            {light.kind === "lamp" ? lampName(items[light.item],light.item) :
              (fixtureNames[light.kind] ?? "Ceiling") + " " + (index+1)} · {label(light.tone)} · {light.on ? light.brightness + "%" : "Off"}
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
        {current.kind !== "lamp" && <button aria-pressed={placing === "move"} onClick={() => place(placing === "move" ? null : "move")}>
          <Move/>Move
        </button>}
      </div>
      {current.kind === "lamp" && <p>Move this lamp in Furniture. Removing its light keeps the furniture.</p>}
      {mounted[active]?.blocked && <p role="alert">The mount no longer fits. Move this light to a clear section of wall.</p>}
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
