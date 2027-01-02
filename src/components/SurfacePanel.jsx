import { useEffect, useRef, useState } from "react"
import { Check, RotateCcw, Upload } from "lucide-react"
import { finishes, finishFor, finishStyle, floorTiles, matchingTile, paint, preset, roomLimit, styledWall } from "./planFinishes"
import { WallPreview } from "./SurfaceDrawing"
import { tileSize } from "./planTextures"
import { floorPixels, importTile, textureLimit } from "./floorTiles"
import { dimension } from "./planMeasurements"
import DisplaySlider from "./DisplaySlider"

const palette = ["#f6eedf", "#d7bc9d", "#b07350", "#8da696", "#6288aa", "#4a4648"]

function Swatch({ kind, color, tile }) {
  const ref = useRef(null)
  useEffect(() => {
    const context = ref.current.getContext("2d")
    const preview = context.createImageData(tileSize, tileSize)
    preview.data.set(floorPixels(kind,tile))
    context.putImageData(preview, 0, 0)
  }, [kind,tile])
  return <span className="surface-chip" style={{ background: color, "--aspect":tile?.aspect }}>
    <canvas width={tileSize} height={tileSize} ref={ref} aria-hidden="true"/>
  </span>
}

function SurfaceImages({ materials, walls, current, change, full, isWall, plan }) {
  const input = useRef(null)
  const [pending,setPending] = useState(null)
  const [error,setError] = useState("")
  const [busy,setBusy] = useState(false)
  const { surfaces, target, rooms } = materials
  const tiles = floorTiles(surfaces,walls)
  // A replacement is still possible at capacity if it frees an image.
  const reset = tiles.length >= textureLimit && paint(target,null,{ walls,surfaces,rooms,plan })
  const limit = reset && floorTiles(reset.surfaces ?? surfaces,reset.walls ?? walls).length >= textureLimit
  function apply(tile) {
    change({ kind:"custom",tile,color:"#ffffff",size:100 })
    setPending(null)
    setError("")
  }
  async function choose(file) {
    if (!file || busy) return
    setBusy(true)
    setError("")
    setPending(null)
    try {
      setPending(await importTile(file))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <div className="floor-images">
    <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label={isWall ? "Wallpaper image" : "Floor texture image"}
      onChange={event => {
        const file = event.target.files[0]
        event.target.value = ""
        choose(file)
      }}/>
    <button disabled={busy || full || !!limit} onClick={() => input.current.click()}>
      <Upload/>{busy ? "Preparing image…" : isWall ? "Choose wallpaper image" : "Choose texture image"}
    </button>
    {error && <p role="alert">{error}</p>}
    {pending && <div className="floor-import">
      <Swatch kind="custom" tile={pending} color="#292929"/>
      <div className="toggle-row">
        <button disabled={full || (limit && !matchingTile(tiles,pending))} onClick={() => apply(pending)}>Use texture</button>
        <button onClick={() => setPending(null)}>Cancel</button>
      </div>
    </div>}
    <p>{limit ? "Eight images in use. Reset a finish to free space." :
      "PNG, JPEG or WebP up to 8 MiB. Stays local. Save plan includes a small copy."}</p>
    {!!tiles.length && <div className="surface-grid" role="group" aria-label="Images on this floor">
      {tiles.map((tile,i) => <button key={i} aria-pressed={current.tile === tile} disabled={full} onClick={() => apply(tile)}>
        <Swatch kind="custom" tile={tile} color={current.tile === tile ? current.color : "#ffffff"}/>
        Image {i+1}
      </button>)}
    </div>}
  </div>
}

export default function SurfacePanel({ walls, materials, scale, setTarget, change, editing, labels, plan }) {
  const gesture = useRef(null)
  const { surfaces, rooms, byRoom, target } = materials
  const current = finishFor(target, walls, surfaces, byRoom)
  const [type, index, side] = target.split(":")
  const isWall = type === "wall" || type === "walls"
  const wall = type === "wall" ? walls[index] : null
  const custom = wall ? (side ? wall[side] : styledWall(wall)) : type === "room" ? byRoom.has(Number(index)) : surfaces[type]
  const full = type === "room" && !custom && surfaces.rooms.length >= roomLimit
  const patch = edit => change({ ...current, ...edit }, false, gesture.current)
  return <div className="tool-group surface-panel">
    <h2>Surface</h2>
    <select aria-label="Surface" value={wall ? "wall:" + index : target} onChange={e => setTarget(e.target.value)}>
      <option value="floor">Floor default</option>
      <option value="walls">Wall default</option>
      {rooms.length > 0 && <optgroup label="Room floors">
        {rooms.map((room, i) => <option key={i} value={"room:" + i} disabled={!room.label}>
          {labels[i].name}{scale ? " · " + dimension(room.area, scale, 2) : ""}{byRoom.has(i) ? " · Custom" : ""}
        </option>)}
      </optgroup>}
      <optgroup label="Individual walls">
        {walls.map((wall, i) => <option key={i} value={"wall:" + i}>Wall {i + 1}{styledWall(wall) ? " · Custom" : ""}</option>)}
      </optgroup>
    </select>
    {wall && <div className="toggle-row wall-sides" role="group" aria-label="Wall side">
      {[["sideA","Side A"],["sideB","Side B"],["","Both"]].map(([key,name]) =>
        <button key={key} aria-pressed={(side ?? "") === key}
          onClick={() => setTarget("wall:" + index + (key ? ":" + key : ""))}>{name}</button>)}
    </div>}
    <p>{wall && !side && (wall.sideA || wall.sideB) ? "This wall has separate finishes. Editing Both replaces them." :
      wall && side ? "Only the selected face changes. Reset restores its base finish." :
      editing ? "Select a wall or floor on the plan." : "Click a wall face or floor in 3D to select it."}</p>
    {isWall && <WallPreview finish={current} {...{ wall,plan,side }}/>}
    {full && <p role="alert">The plan has {roomLimit} custom floors. Reset a room to add another.</p>}
    <SurfaceImages key={target} {...{ materials,walls,current,change,full,isWall,plan }}/>
    <div className="surface-grid">
      {Object.entries(finishes).filter(([,item]) => isWall ? !item.floorOnly : !item.wallOnly)
        .sort((a,b) => Number(!!b[1].wallOnly) - Number(!!a[1].wallOnly)).map(([kind, item]) => (
        <button key={kind} aria-pressed={current.kind === kind} disabled={full}
          onClick={() => change(preset(kind))}>
          <Swatch kind={kind} color={current.kind === kind ? current.color : item.color}/>
          {item.name}
        </button>
      ))}
    </div>
    <div className="item-colors" role="group" aria-label="Surface tint">
      {["#ffffff",...palette].map(color => <button key={color} style={{ "--chip": color }} aria-label={"Use tint " + color}
        disabled={full} aria-pressed={current.color === color} onClick={() => patch({ color })}/>)}
      <input type="color" value={current.color} disabled={full} aria-label="Custom surface color"
        onClick={() => { gesture.current = Symbol() }} onBlur={() => { gesture.current = null }}
        onChange={e => patch({ color: e.target.value })}/>
    </div>
    {!full && (current.kind !== "solid" || !isWall) && <div onPointerDown={() => { gesture.current = Symbol() }}
      onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}>
      {current.kind !== "solid" && <DisplaySlider label="Pattern size" value={current.size} min={25} max={250}
        onChange={size => patch({ size })}/>}
      {current.kind !== "solid" && <>
        <DisplaySlider label="Direction" value={current.rotation ?? 0} min={0} max={359} unit="°"
          onChange={rotation => patch({ rotation })}/>
        <div className="toggle-row pattern-angles">
          {[0,45,90,135].map(rotation => <button key={rotation} aria-pressed={rotation === (current.rotation ?? 0)}
            onClick={() => patch({rotation})}>{rotation}°</button>)}
        </div>
      </>}
      {!isWall && <DisplaySlider label="Gloss" value={current.gloss ?? Math.round((1-finishStyle(current).roughness)*100)}
        onChange={gloss => patch({ gloss })}/>}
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
