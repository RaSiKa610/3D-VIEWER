import { useLayoutEffect, useRef, useState } from "react"
import { ChevronDown, RotateCcw, Sun, SwatchBook } from "lucide-react"
import DisplaySlider from "./DisplaySlider"
import { backgrounds, defaultLighting, environments } from "./lighting"

const tones = [["Warm", "#ffbb83"], ["Neutral", "#ffffff"], ["Cool", "#9bcaff"]]
const palette = [
  ["Snow", "#ffffff"], ["Mist", "#e6ecf5"], ["Sand", "#eedcc7"],
  ["Sky", "#90bfe3"], ["Slate", "#35435a"], ["Black", "#000000"],
]

function ColorSetting({ label, value, onChange }) {
  return (
    <label className="scene-color">
      {label}<span>{value.toUpperCase()}</span>
      <input type="color" aria-label={label} value={value} onChange={e => onChange(e.target.value)}/>
    </label>
  )
}

export default function LightingEditor({ lighting, setLighting, environment, setEnvironment, cloud, paused }) {
  const [open, setOpen] = useState(false)
  const [backdrop, setBackdrop] = useState(false)
  const panel = useRef(null)
  useLayoutEffect(() => {
    if (open) panel.current.scrollIntoView({ block: "nearest" })
  }, [open, backdrop])
  const update = key => value => setLighting(current => ({ ...current, [key]: value }))
  const { exposure, intensity, tint, angle, shadow, background, top, bottom } = lighting
  return (
    <div className="display-tool scene-tool" ref={panel}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {cloud ? <SwatchBook/> : <Sun/>}{cloud ? "Background" : "Lighting & background"}<ChevronDown/>
      </button>
      {open && (
        <div className="scene-settings">
          {!cloud && <div className="toggle-row">
            <button aria-pressed={!backdrop} onClick={() => setBackdrop(false)}>Lighting</button>
            <button aria-pressed={backdrop} onClick={() => setBackdrop(true)}>Background</button>
          </div>}
          {cloud || backdrop ? (
            <>
              <label className="light-select">
                Style
                <select value={background} onChange={e => update("background")(e.target.value)}>
                  {backgrounds.map(name => <option key={name} value={name}>{name[0].toUpperCase() + name.slice(1)}</option>)}
                </select>
              </label>
              {(background === "solid" || background === "gradient") && (
                <>
                  <ColorSetting label={background === "solid" ? "Color" : "Top color"} value={top} onChange={update("top")}/>
                  {background === "gradient" && <ColorSetting label="Bottom color" value={bottom} onChange={update("bottom")}/>}
                  {background === "solid" && (
                    <div className="scene-palette" role="group" aria-label="Background swatches">
                      {palette.map(([name, color]) => (
                        <button key={name} title={name} aria-label={name} aria-pressed={top === color}
                          style={{ "--swatch": color }} onClick={() => update("top")(color)}/>
                      ))}
                    </div>
                  )}
                </>
              )}
              {background === "transparent" && <p>The checkerboard stays out of your PNG.</p>}
            </>
          ) : (
            <>
              <label className="light-select">
                Environment
                <select value={environment} onChange={e => setEnvironment(e.target.value)}>
                  {environments.map(name => <option key={name} value={name}>
                    {name === "local" ? "Softbox" : name[0].toUpperCase() + name.slice(1)}
                  </option>)}
                </select>
              </label>
              {environment !== "local" && <p>HDR reflections need internet access.</p>}
              <DisplaySlider label="Exposure" value={exposure} min={10} max={250} onChange={update("exposure")}/>
              <DisplaySlider label="Key light" value={intensity} max={300} onChange={update("intensity")}/>
              <DisplaySlider label="Direction" value={angle} max={360} unit="°" onChange={update("angle")}/>
              <ColorSetting label="Light color" value={tint} onChange={update("tint")}/>
              <div className="toggle-row">
                {tones.map(([name, color]) => <button key={name} aria-pressed={color === tint}
                  onClick={() => update("tint")(color)}>{name}</button>)}
              </div>
              <DisplaySlider label="Ground shadow" value={shadow} disabled={paused || !intensity} onChange={update("shadow")}/>
              {paused && <p>Shadows pause during cuts and exploded views.</p>}
              {!paused && !intensity && <p>Raise the key light to cast a shadow.</p>}
            </>
          )}
          <button className="scene-reset" onClick={() => {
            setLighting(defaultLighting)
            setEnvironment("local")
          }}><RotateCcw/>{cloud ? "Reset background" : "Reset lighting & background"}</button>
        </div>
      )}
    </div>
  )
}
