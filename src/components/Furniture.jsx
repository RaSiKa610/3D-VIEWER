import { useRef } from "react"
import { Copy, Plus, RotateCcw, RotateCw, Scan, Trash2, X } from "lucide-react"
import { catalog, itemLimit, itemScale, newItem } from "./furniture"
import DisplaySlider from "./DisplaySlider"
import { FurnitureDimensions } from "./FloorMeasures.jsx"

const colors = ["#79ad99", "#799ac4", "#d99267", "#d7a46c", "#f1e5ce", "#615863"]

// Project the same parts used for rendering, in bottom-to-top order.
export function Footprint({ item, selected, preview }) {
  const { width, depth, parts } = catalog[item.kind]
  return (
    <g opacity={preview ? 0.72 : 1}>
      <rect x={-width / 2} y={-depth / 2} width={width} height={depth} fill="transparent"/>
      {parts.map((p, index) => (
        <rect key={index} x={p.x - p.width / 2} y={p.z - p.depth / 2} width={p.width} height={p.depth}
          rx={p.shape === "oval" ? p.width * 0.44 : Math.min(6, p.width / 5, p.depth / 5)}
          ry={p.shape === "oval" ? p.depth * 0.44 : undefined}
          fill={p.color ?? item.color} stroke="#211f22" strokeWidth={Math.min(1.4, p.depth / 4)}/>
      ))}
      {(selected || preview) && <rect x={-width / 2 - 5} y={-depth / 2 - 5} width={width + 10} height={depth + 10}
        rx="6" fill="none" stroke={preview ? "#ffffff" : "#ff853d"} strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
    </g>
  )
}

export function FurnitureSymbol({ item, plan, index, selected, preview }) {
  return (
    <g data-item={index} pointerEvents={preview ? "none" : undefined}
      transform={`translate(${item.x * plan.imageWidth} ${item.y * plan.imageHeight}) rotate(${item.rotation}) scale(${itemScale(plan, item)})`}>
      <title>{catalog[item.kind].label}</title>
      <Footprint item={item} selected={selected} preview={preview}/>
    </g>
  )
}

export function FurniturePanel({ items, active, placing, onPlace, select, change, remove, editing, inspect, inspecting, plan, scale }) {
  const drag = useRef(null)
  const item = items[active]
  const full = items.length >= itemLimit
  const update = patch => change({ ...item, ...patch }, drag.current)
  return (
    <div className="tool-group furnishings">
      <div className="furniture-heading">
        <h2>{item ? catalog[item.kind].label : "Furniture"}</h2>
        {item && <button onClick={() => select(null)}><Plus/>Add another</button>}
        {placing && <button onClick={() => onPlace(null)}><X/>Cancel</button>}
      </div>
      {items.length > 0 && <select aria-label="Selected furniture" value={active ?? ""}
        onChange={e => select(e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">Placed items ({items.length})</option>
        {items.map((entry, i) => <option key={i} value={i}>{i + 1} · {catalog[entry.kind].label}</option>)}
      </select>}
      {item ? <>
        <button className="inspect-piece" onClick={inspect} aria-pressed={inspecting}>
          <Scan/>{inspecting ? "Return to layout" : "Inspect in 3D"}
        </button>
        {scale && <FurnitureDimensions key={active + scale.unit} {...{ plan, item, scale }}
          resize={scale => change({ ...item, scale })}/>}
        <div onPointerDown={() => { drag.current = Symbol() }} onPointerUp={() => { drag.current = null }}
          onPointerCancel={() => { drag.current = null }}>
          <DisplaySlider label="Size" min={25} max={200} value={Math.round(item.scale)} onChange={scale => update({ scale })}/>
          <DisplaySlider label="Rotation" max={359} unit="°" value={item.rotation} onChange={rotation => update({ rotation })}/>
        </div>
        <div className="toggle-row">
          <button aria-label="Rotate left 90 degrees" onClick={() => update({ rotation: (item.rotation + 270) % 360 })}><RotateCcw/>90°</button>
          <button aria-label="Rotate right 90 degrees" onClick={() => update({ rotation: (item.rotation + 90) % 360 })}><RotateCw/>90°</button>
        </div>
        <div className="item-colors" role="group" aria-label="Furniture color">
          {colors.map(color => <button key={color} style={{ "--chip": color }} aria-label={"Use color " + color}
            aria-pressed={item.color === color} onClick={() => update({ color })}/>)}
          <input type="color" aria-label="Custom furniture color" value={item.color} onChange={e => update({ color: e.target.value })}/>
        </div>
        <div className="toggle-row">
          <button disabled={full} onClick={() => onPlace(item)}><Copy/>Duplicate</button>
          <button className="remove-wall" onClick={remove}><Trash2/>Delete</button>
        </div>
        <p>{editing ? "Drag to move. Press R to rotate." : "Switch to Edit 2D to move this item."}</p>
      </> : <>
        <p role="status">{full ? "Furniture limit reached. Delete an item to add another." :
          placing ? "Tap the plan to place the " + catalog[placing.kind].label.toLowerCase() + "." :
          "Choose a piece, then tap the 2D plan to place it."}</p>
        <div className="item-grid">
          {Object.entries(catalog).map(([kind, design]) => (
            <button key={kind} disabled={full} aria-pressed={placing?.kind === kind}
              onClick={() => onPlace(placing?.kind === kind ? null : newItem(kind))}>
              <svg aria-hidden="true" viewBox={`${-design.width / 2 - 3} ${-design.depth / 2 - 3} ${design.width + 6} ${design.depth + 6}`}>
                <Footprint item={newItem(kind)}/>
              </svg>
              {design.label}
            </button>
          ))}
        </div>
      </>}
    </div>
  )
}
