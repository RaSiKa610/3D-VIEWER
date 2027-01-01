import { useRef } from "react"
import { Copy, Plus, RotateCcw, RotateCw, Scan, Trash2, X } from "lucide-react"
import { catalog, itemCategory, itemDimensions, itemParts, itemLimit, itemScale, newItem } from "./furniture"
import { upperLabels, worktops } from "./kitchen"
import { bathLayouts, bathStyles, hardware } from "./bathroom"
import { kitchenTool, layouts, moduleScale } from "./kitchenLayout"
import KitchenPresets from "./KitchenPresets"
import { dimension } from "./planMeasurements"
import DisplaySlider from "./DisplaySlider"
import { FurnitureDimensions } from "./FloorMeasures.jsx"

const colors = ["#79ad99", "#799ac4", "#d99267", "#d7a46c", "#f1e5ce", "#615863"]

// Project the same parts used for rendering, in bottom-to-top order.
export function Footprint({ item, selected, preview }) {
  const { width, depth, kitchen: modular, bathroom } = itemDimensions(item)
  const parts = itemParts(item)
  return (
    <g opacity={preview ? 0.72 : 1}>
      <rect x={-width / 2} y={-depth / 2} width={width} height={depth} fill="transparent"/>
      {parts.map((p, index) => (
        <rect key={index} x={p.x - p.width / 2} y={p.z - p.depth / 2} width={p.width} height={p.depth}
          rx={p.shape === "disc" ? p.width/2 : ["oval","basin","seat"].includes(p.shape) ? p.width * 0.44 : modular || bathroom ? 0.25 : Math.min(6, p.width / 5, p.depth / 5)}
          ry={["oval","basin","seat"].includes(p.shape) ? p.depth * 0.44 : undefined}
          fill={p.shape === "seat" ? "#c5dde2" : p.color ?? item.color} stroke="#211f22" strokeWidth={Math.min(modular || bathroom ? 0.35 : 1.4, p.depth / 4)}/>
      ))}
      {(modular || bathroom) && <path d={`M-3 ${depth/2-4}h6l-3 3Z`} fill="#e97335" stroke="#49200b" strokeWidth=".5"/>}
      {(selected || preview) && <rect x={-width / 2 - 1} y={-depth / 2 - 1} width={width + 2} height={depth + 2}
        rx="2" fill="none" stroke={preview || "#ff853d"} strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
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

function LayoutPicker({ items, placing, onPlace, size, bathroom }) {
  return <>
    <h3>Start with a layout</h3>
    <div className="item-grid kitchen-layouts">
      {Object.entries(bathroom ? bathLayouts : layouts).map(([key, layout]) =>
        <button key={key} disabled={items.length + layout.pieces.length > itemLimit}
          aria-pressed={placing?.layout === key}
          onClick={() => onPlace(placing?.layout === key ? null : kitchenTool(null, size, key))}>
          <svg aria-hidden="true" viewBox={`0 ${(layout.depth-135)/2} ${layout.width} 135`}>
            {layout.pieces.map(([kind,x,y,r = 0],i) => {
              const { width, depth } = catalog[kind]
              return <rect key={i} x={x-width/2+1} y={y-depth/2+1} width={width-2} height={depth-2}
                rx="3" transform={`rotate(${r} ${x} ${y})`} fill={["sink","island","vanity"].includes(kind) ? "#ff955b" : "#a7c8be"}/>
            })}
          </svg>
          {layout.label}
        </button>)}
    </div>
    <h3>{bathroom ? "Individual fixtures" : "Individual units"}</h3>
  </>
}

function PresetPreview({ preset, plan, rotation }) {
  const { width, depth, pieces } = preset
  const [w,h] = rotation % 180 ? [depth,width] : [width,depth]
  const unit = Math.max(plan.imageWidth, plan.imageHeight) / 1000
  return <svg className="preset-preview" role="img" aria-label="Imported kitchen layout"
    viewBox={`${-w/2} ${-h/2} ${w} ${h}`}>
    <g transform={`rotate(${rotation})`}>
      {pieces.map((piece,i) => {
        const { width: x, depth: y } = itemDimensions(piece)
        return <g key={i} transform={`translate(${piece.x-width/2} ${piece.y-depth/2}) rotate(${piece.rotation}) scale(${itemScale(plan,piece)/unit})`}>
          <title>{catalog[piece.kind].label}</title>
          <rect x={-x/2} y={-y/2} width={x} height={y} fill={piece.color} stroke="#15171a" strokeWidth="1"/>
          <path d={`M${-x/2+2} ${y/2-3}h${x-4}`} stroke="#ff945c" strokeWidth="3"/>
        </g>
      })}
    </g>
  </svg>
}

function KitchenSettings({ item, update, applyFinish }) {
  const options = catalog[item.kind].upper
  return <>
    {options.length > 1 && <label>Above counter
      <select value={item.upper} onChange={e => update({ upper: e.target.value })}>
        {options.map(key => <option key={key} value={key}>{upperLabels[key]}</option>)}
      </select>
    </label>}
    {item.kind !== "fridge" && <>
      <label>Cabinet finish
        <select value={item.finish} onChange={e => update({ finish: e.target.value })}>
          <option value="matte">Paint</option><option value="wood">Wood grain</option>
        </select>
      </label>
      <label>Worktop
        <select value={item.worktop} onChange={e => update({ worktop: e.target.value })}>
          {Object.entries(worktops).map(([key,[label]]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <button className="inspect-piece" onClick={() => applyFinish(item)}>Match cabinets on this floor</button>
    </>}
  </>
}

function BathSettings({ item, update, decorate }) {
  return <>
    <h3>Hardware</h3>
    <div className="surface-grid bath-options">
      {Object.entries(hardware).map(([key,color]) =>
        <button key={key} aria-pressed={item.metal === key} onClick={() => update({ metal: key })}>
          <span style={{ background: color }}/>{key[0].toUpperCase() + key.slice(1)}
        </button>)}
    </div>
    <h3>Room finishes</h3>
    {decorate ? <>
      <div className="surface-grid bath-options">
        {Object.values(bathStyles).map(style =>
          <button key={style.label} onClick={() => decorate(style)} title={style.floor + " floor · " + style.metal + " hardware"}>
            <span style={{ background: `linear-gradient(115deg, ${style.color} 45%, ${style.wood} 45% 70%, ${style.accent} 70%)` }}/>
            {style.label}
          </button>)}
      </div>
      <p>Applies flooring, fixture colors and hardware to this room. Undo reverses the whole change.</p>
    </> : <p>Place this fixture inside a closed room to style the bathroom.</p>}
  </>
}

export function FurniturePanel({ items, active, placing, onPlace, select, change, remove, editing, inspect, inspecting,
  plan, scale, walls, modular, bathroom, decorate, applyFinish, warning }) {
  const drag = useRef(null)
  const item = items[active]
  const full = items.length >= itemLimit
  const category = bathroom ? "bathroom" : modular ? "kitchen" : "furniture"
  const size = modular || bathroom ? moduleScale(plan, walls, scale) : 100
  const preset = placing?.preset
  const layout = preset ?? (bathroom ? bathLayouts : layouts)[placing?.layout]
  const sideways = placing?.rotation % 180 === 90
  const unit = Math.max(plan.imageWidth, plan.imageHeight) * (placing?.scale ?? size) / 100000
  const update = patch => change({ ...item, ...patch }, drag.current)
  return (
    <div className="tool-group furnishings">
      <div className="furniture-heading">
        <h2>{item ? catalog[item.kind].label : bathroom ? "Bathroom" : modular ? "Kitchen" : "Furniture"}</h2>
        {item && <button onClick={() => select(null)}><Plus/>Add another</button>}
        {placing && <button onClick={() => onPlace(null)}><X/>Cancel</button>}
      </div>
      {modular && !placing && <KitchenPresets {...{ plan, walls, items, scale, onPlace }}/>}
      {items.length > 0 && <select aria-label="Selected furniture" value={active ?? ""}
        onChange={e => select(e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">Placed items ({items.length})</option>
        {items.map((entry, i) => <option key={i} value={i}>{i + 1} · {catalog[entry.kind].label}
          {entry.upper && entry.upper !== "none" ? " + " + upperLabels[entry.upper] : ""}</option>)}
      </select>}
      {item ? <>
        <button className="inspect-piece" onClick={inspect} aria-pressed={inspecting}>
          <Scan/>{inspecting ? "Return to layout" : "Inspect in 3D"}
        </button>
        {warning && <p role="alert">{warning}</p>}
        {scale && <FurnitureDimensions key={active + scale.unit} {...{ plan, item, scale }}
          resize={scale => change({ ...item, scale })}/>}
        <div onPointerDown={() => { drag.current = Symbol() }} onPointerUp={() => { drag.current = null }}
          onPointerCancel={() => { drag.current = null }}>
          <DisplaySlider label="Size" min={25} max={200} value={Math.round(item.scale)} onChange={scale => update({ scale })}/>
          {modular && <DisplaySlider label="Unit width" min={60} max={160} value={item.span} onChange={span => update({ span })}/>}
          <DisplaySlider label="Rotation" max={359} unit="°" value={item.rotation} onChange={rotation => update({ rotation })}/>
        </div>
        <div className="toggle-row">
          <button aria-label="Rotate left 90 degrees" onClick={() => update({ rotation: (item.rotation + 270) % 360 })}><RotateCcw/>90°</button>
          <button aria-label="Rotate right 90 degrees" onClick={() => update({ rotation: (item.rotation + 90) % 360 })}><RotateCw/>90°</button>
        </div>
        <div className="item-colors" role="group" aria-label="Furniture color">
          {(modular ? ["#538076", "#d1a26d", "#38475d", "#ece3d4", "#ac6247", "#383737"] : colors).map(color => <button key={color} style={{ "--chip": color }} aria-label={"Use color " + color}
            aria-pressed={item.color === color} onClick={() => update({ color })}/>)}
          <input type="color" aria-label="Custom furniture color" value={item.color} onChange={e => update({ color: e.target.value })}/>
        </div>
        {modular && <KitchenSettings item={item} update={update} applyFinish={applyFinish}/>}
        {bathroom && <BathSettings {...{ item, update, decorate }}/>}
        <div className="toggle-row">
          <button disabled={full} onClick={() => onPlace(item)}><Copy/>Duplicate</button>
          <button className="remove-wall" onClick={remove}><Trash2/>Delete</button>
        </div>
        <p>{editing ? "Drag to move. Press R to rotate." : "Switch to Edit 2D to move this item."}</p>
      </> : <>
        <p role="status">{full ? "Furniture limit reached. Delete an item to add another." :
          layout ? layout.label + " · " + dimension((sideways ? layout.depth : layout.width)*unit,scale) + " × " +
            dimension((sideways ? layout.width : layout.depth)*unit,scale) + ". Tap the plan to place " +
            layout.pieces.length + (layout.pieces.length === 1 ? " unit." : " units.") :
          placing ? "Tap the plan to place the " + catalog[placing.kind].label.toLowerCase() + "." :
          bathroom ? "Choose a layout or fixture. Select a placed fixture to style the room." :
          modular ? "Choose a layout or a single unit. Select any counter to customize what goes above it." :
          "Choose a piece, then tap the 2D plan to place it."}</p>
        {(modular || bathroom) && placing && <>
          {preset && <PresetPreview preset={preset} plan={plan} rotation={placing.rotation}/>}
          {preset && <p>{preset.adjusted ? "Scaled to fit the editor’s size limits. Check dimensions before placing."
            : preset.measured ? "100% preserves the original measurements."
            : "Size estimated from the plans. Check the preview before placing."}</p>}
          {(!preset || preset.min < preset.max) && <DisplaySlider label="Size" min={preset?.min ?? 25} max={preset?.max ?? 200}
            value={Math.round(placing.scale)} onChange={scale => onPlace({ ...placing, scale })}/>}
          <button className="inspect-piece" onClick={() => onPlace({ ...placing, rotation: (placing.rotation + 90) % 360 })}>
            <RotateCw/>Rotate 90° · {placing.rotation}°
          </button>
        </>}
        {(modular || bathroom) && !preset && <LayoutPicker {...{ items, placing, onPlace, size, bathroom }}/>}
        {!preset && <div className="item-grid">
          {Object.entries(catalog).filter(([kind]) => itemCategory(kind) === category).map(([kind, design]) => (
            <button key={kind} disabled={full} aria-pressed={placing?.kind === kind}
              onClick={() => onPlace(placing?.kind === kind ? null : { ...newItem(kind), scale: size })}>
              <svg aria-hidden="true" viewBox={`${-design.width / 2 - 3} ${-design.depth / 2 - 3} ${design.width + 6} ${design.depth + 6}`}>
                <Footprint item={newItem(kind)}/>
              </svg>
              {design.label}
            </button>
          ))}
        </div>}
      </>}
    </div>
  )
}
