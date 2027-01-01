import { useEffect, useRef } from "react"
import { Check, RotateCcw } from "lucide-react"
import { finishes, finishFor, preset, roomLimit } from "./planFinishes"
import { texturePixels, tileSize } from "./planTextures"
import { dimension } from "./planMeasurements"
import DisplaySlider from "./DisplaySlider"

const palette = ["#f6eedf", "#d7bc9d", "#b07350", "#8da696", "#6288aa", "#4a4648"]

function Swatch({ kind, color }) {
  const ref = useRef(null)
  useEffect(() => {
    const context = ref.current.getContext("2d")
    const preview = context.createImageData(tileSize, tileSize)
    preview.data.set(texturePixels(kind))
    context.putImageData(preview, 0, 0)
  }, [kind])
  return <span className="surface-chip" style={{ background: color }}>
    <canvas width={tileSize} height={tileSize} ref={ref} aria-hidden="true"/>
  </span>
}

export default function SurfacePanel({ walls, materials, scale, setTarget, change, editing, labels }) {
  const gesture = useRef(null)
  const { surfaces, rooms, byRoom, target } = materials
  const current = finishFor(target, walls, surfaces, byRoom)
  const [type, index] = target.split(":")
  const isWall = type === "wall" || type === "walls"
  const custom = type === "wall" ? walls[index]?.finish : type === "room" ? byRoom.has(Number(index)) : surfaces[type]
  const full = type === "room" && !custom && surfaces.rooms.length >= roomLimit
  const patch = edit => change({ ...current, ...edit }, false, gesture.current)
  return <div className="tool-group surface-panel">
    <h2>Surface</h2>
    <select aria-label="Surface" value={target} onChange={e => setTarget(e.target.value)}>
      <option value="floor">Floor default</option>
      <option value="walls">Wall default</option>
      {rooms.length > 0 && <optgroup label="Room floors">
        {rooms.map((room, i) => <option key={i} value={"room:" + i} disabled={!room.label}>
          {labels[i].name}{scale ? " · " + dimension(room.area, scale, 2) : ""}{byRoom.has(i) ? " · Custom" : ""}
        </option>)}
      </optgroup>}
      <optgroup label="Individual walls">
        {walls.map((wall, i) => <option key={i} value={"wall:" + i}>Wall {i + 1}{wall.finish ? " · Custom" : ""}</option>)}
      </optgroup>
    </select>
    <p>{editing ? "Select a wall or floor here. Switch to 3D to see textures." : "Click a wall or floor in 3D to select it."}</p>
    {full && <p role="alert">The plan has {roomLimit} custom floors. Reset a room to add another.</p>}
    <div className="surface-grid">
      {Object.entries(finishes).map(([kind, item]) => (
        <button key={kind} aria-pressed={current.kind === kind} disabled={full}
          onClick={() => change(preset(kind))}>
          <Swatch kind={kind} color={current.kind === kind ? current.color : item.color}/>
          {item.name}
        </button>
      ))}
    </div>
    <div className="item-colors" role="group" aria-label="Surface tint">
      {palette.map(color => <button key={color} style={{ "--chip": color }} aria-label={"Use tint " + color}
        disabled={full} aria-pressed={current.color === color} onClick={() => patch({ color })}/>)}
      <input type="color" value={current.color} disabled={full} aria-label="Custom surface color"
        onClick={() => { gesture.current = Symbol() }} onBlur={() => { gesture.current = null }}
        onChange={e => patch({ color: e.target.value })}/>
    </div>
    {current.kind !== "solid" && !full && <div onPointerDown={() => { gesture.current = Symbol() }}
      onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
      <DisplaySlider label="Pattern size" value={current.size} min={25} max={250}
        onChange={size => patch({ size })}/>
    </div>}
    <div className="surface-actions">
      <button onClick={() => change(current, true)}><Check/>{isWall ? "Apply to all walls" : "Apply to full floor"}</button>
      <button disabled={!custom} onClick={() => change(null)}><RotateCcw/>Reset</button>
    </div>
    <p>{isWall ? "Wall default keeps custom walls. Apply to all walls replaces them." :
      "Floor default keeps custom rooms. Apply to full floor replaces them."}</p>
    {!rooms.length && !isWall && <p>Connect wall outlines to edit individual room floors.</p>}
    {surfaces.rooms.length > byRoom.size && <p role="status">Some room finishes are hidden after wall edits. Close the room again or apply to the full floor to clear them.</p>}
  </div>
}
