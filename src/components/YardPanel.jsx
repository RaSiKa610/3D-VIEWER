import { useEffect, useRef } from "react"
import { Move, RotateCw, Trash2, Trees, Sprout, Fence, Waves, Armchair, Grid2X2, Footprints, TreePine, Flower2 } from "lucide-react"
import { grounds, facades, plants, yardLimit } from "./landscape"
import DisplaySlider from "./DisplaySlider"

const icons = { tree: Trees, pine: TreePine, hedge: Sprout, flowers: Flower2, path: Footprints,
  patio: Grid2X2, bench: Armchair, pool: Waves, fence: Fence }

export default function YardPanel({ editor }) {
  const gesture = useRef(null)
  const { yard, index, current, placing, error, change, above, setAbove, cancel, modify, move, remove, select, begin } = editor
  const item = placing || current
  const rotate = () => modify({ rotation: (item.rotation + 90) % 360 })
  useEffect(() => {
    function shortcut(e) {
      if (e.key === "Escape") return cancel()
      if (!item || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      if (e.key.toLowerCase() === "r") rotate()
      if (e.key === "Delete" && !placing && !e.repeat) remove()
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  })
  return <div className="tool-group yard-panel" onPointerDown={e => {
    if (e.target.type === "range") gesture.current = Symbol()
  }} onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
    <div className="toggle-row">
      <button aria-pressed={!above} onClick={() => setAbove(false)}>Perspective</button>
      <button aria-pressed={above} onClick={() => setAbove(true)}>Top view</button>
    </div>
    {item && <div className="yard-controls">
      <h2>{placing ? current ? "Move" : "Place" : "Edit"} {plants[item.kind].label}</h2>
      {placing && <p>Tap clear ground to place.{!above && " Drag to orbit."}</p>}
      <DisplaySlider label="Size" value={item.size} min={40} max={180} onChange={size => modify({ size }, gesture.current)}/>
      <div className="toggle-row">
        {!placing && <button onClick={move}><Move/>Move</button>}
        <button onClick={rotate}><RotateCw/>{item.rotation}°</button>
        {!placing && <button aria-label="Remove item" onClick={remove}><Trash2/></button>}
        <button onClick={cancel}>{placing ? "Cancel" : "Done"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>}
    <h2>Landscape · {yard.items.length}/{yardLimit}</h2>
    <div className="yard-grid">
      {Object.entries(plants).map(([kind, { label }]) => {
        const Icon = icons[kind]
        return <button key={kind} aria-pressed={!current && placing?.kind === kind}
          disabled={yard.items.length >= yardLimit} onClick={() => begin(kind)}>
          <Icon/>{label}
        </button>
      })}
    </div>
    {yard.items.length > 0 && <select aria-label="Selected yard item" value={index ?? ""}
      onChange={e => select(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">Select an item on the plot</option>
      {yard.items.map((p, i) => <option key={i} value={i}>{i + 1} · {plants[p.kind].label}</option>)}
    </select>}
    <h2>Exterior walls</h2>
    <div className="yard-grid finishes">
      {[["original", {}], ...Object.entries(facades)].map(([name, { color }]) =>
        <button key={name} aria-pressed={yard.facade === name} onClick={() => change({ facade: name })}>
          <span style={{ background: color }}/>{name}
        </button>)}
    </div>
    <h2>Ground</h2>
    <div className="toggle-row finishes">
      {Object.entries(grounds).map(([name, color]) => <button key={name}
        aria-pressed={yard.ground === name} onClick={() => change({ ground: name })}>
        <span style={{ background: color }}/>{name}
      </button>)}
    </div>
    <p>Choose an item, then tap the plot. Select an existing item to move or resize it. Use R to rotate or Esc to finish.</p>
  </div>
}
