import { useRef } from "react"
import { Copy, Lightbulb, Plus, RotateCcw, RotateCw, Scan, Trash2, X } from "lucide-react"
import { hasLamp } from "./floorLighting"
import { mountedKind } from "./decor"
import { catalog, itemCategory, itemDimensions, itemParts, itemLimit, itemScale, newItem } from "./furniture"
import { upperLabels, worktops } from "./kitchen"
import { bathStyles, hardware } from "./bathroom"
import { palettes } from "./interiors"
import { kitchenTool, roomLayouts, moduleScale } from "./kitchenLayout"
import KitchenPresets from "./KitchenPresets"
import { dimension } from "./planMeasurements"
import DisplaySlider from "./DisplaySlider"
import { FurnitureDimensions } from "./FloorMeasures.jsx"

const colors = ["#79ad99", "#799ac4", "#d99267", "#d7a46c", "#f1e5ce", "#615863"]

// Project the same parts used for rendering, in bottom-to-top order.
export function Footprint({ item, selected, preview }) {
  const { width, depth, kitchen: modular, bathroom, category } = itemDimensions(item)
  const parts = itemParts(item)
  return (
    <g opacity={preview ? 0.72 : 1}>
      <rect x={-width / 2} y={-depth / 2} width={width} height={depth} fill="transparent"/>
      {parts.map((p, index) => (
        <rect key={index} x={p.x - p.width / 2} y={p.z - p.depth / 2} width={p.width} height={p.depth}
          rx={p.shape === "disc" ? p.width/2 : ["oval","basin","seat"].includes(p.shape) ? p.width * 0.44 : modular || bathroom ? 0.25 : Math.min(6, p.width / 5, p.depth / 5)}
          ry={["oval","basin","seat"].includes(p.shape) ? p.depth * 0.44 : undefined}
          fill={p.shape === "seat" ? "#c5dde2" : p.color ?? item.color} stroke="#211f22" strokeWidth={Math.min(modular || bathroom || category ? 0.35 : 1.4, p.depth / 4)}/>
      ))}
      {(modular || bathroom || category && item.kind !== "rug") && <path d={`M-3 ${depth/2-4}h6l-3 3Z`} fill="#e97335" stroke="#49200b" strokeWidth=".5"/>}
      {(selected || preview) && <rect x={-width / 2 - 1} y={-depth / 2 - 1} width={width + 2} height={depth + 2}
        rx="2" fill="none" stroke={preview || "#ff853d"} strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
    </g>
  )
}

export function FurnitureLayer({ items, plan, active }) {
  // Draw rugs first while preserving the original indices for picking and dragging.
  return [true,false].map(rug => items.map((item,index) => (item.kind === "rug") === rug &&
    <FurnitureSymbol key={index} item={item} index={index} selected={active === index} plan={plan}/>))
}

export function FurnitureSymbol({ item, plan, index, selected, preview }) {
  return (
    <g data-item={index} pointerEvents={preview ? "none" : undefined}
      transform={`translate(${item.x * plan.imageWidth} ${item.y * plan.imageHeight}) rotate(${item.fit ? item.fit.angle*180/Math.PI : item.rotation}) scale(${itemScale(plan, item)})`}>
      <title>{catalog[item.kind].label}</title>
      <Footprint item={item} selected={selected} preview={preview}/>
    </g>
  )
}

function LayoutPicker({ items, placing, onPlace, size, category }) {
  return <>
    <h3>Start with a layout</h3>
    <div className="item-grid kitchen-layouts">
      {Object.entries(roomLayouts[category]).map(([key, layout]) =>
        <button key={key} disabled={items.length + layout.pieces.length > itemLimit}
          aria-pressed={placing?.layout === key}
          onClick={() => onPlace(placing?.layout === key ? null : kitchenTool(null, size, key))}>
          <svg aria-hidden="true" viewBox={`0 ${Math.min(0,(layout.depth-135)/2)} ${layout.width} ${Math.max(135,layout.depth)}`}>
            {layout.pieces.map(([kind,x,y,r = 0],i) => {
              const { width, depth } = catalog[kind]
              return <rect key={i} x={x-width/2+1} y={y-depth/2+1} width={width-2} height={depth-2}
                rx="3" transform={`rotate(${r} ${x} ${y})`} fill={kind === "rug" ? "#50605e" :
                  ["sink","island","vanity","queen","single","lounge"].includes(kind) ? "#ff955b" : "#a7c8be"}/>
            })}
          </svg>
          {layout.label}
        </button>)}
    </div>
    <h3>{category === "bathroom" ? "Individual fixtures" : category === "kitchen" ? "Individual units" : "Individual pieces"}</h3>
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

const categories = { furniture: "Basics", bedroom: "Bedroom", living: "Living room", decor:"Decor" }

function mountTip(kind) {
  return mountedKind(kind) === "window" ? "Tap beside a window to fit the curtains." :
    "Tap near the wall face you want to decorate."
}

function InteriorSettings({ item, update, coordinate }) {
  const parts = catalog[item.kind].parts
  return <>
    <div className="piece-finishes">
      {["accent","timber"].filter(key => parts.some(p => p.color === key)).map(key =>
        <label key={key}>{key === "accent" ? "Accent" : "Wood"}
          <input type="color" value={item[key]} onChange={e => update({ [key]: e.target.value })}/>
        </label>)}
    </div>
    {coordinate && <>
      <h3>Match this room</h3>
      <div className="surface-grid bath-options">
        {Object.values(palettes).map(p => <button key={p.label} onClick={() => coordinate(p)}>
          <span style={{ background: `linear-gradient(115deg, ${p.fabric} 45%, ${p.accent} 45% 70%, ${p.timber} 70%)` }}/>
          {p.label}
        </button>)}
      </div>
      <p>Recolors Bedroom and Living room pieces in this room together.</p>
    </>}
  </>
}

// Project the fronts, sides and tops from the same parts used in the scene.
function PieceIcon({ kind }) {
  const item = newItem(kind)
  const { width, depth, height } = catalog[kind]
  const w = width + depth*0.52, h = height + depth*0.42
  return <svg aria-hidden="true" viewBox={`${-w/2-1} ${-h-1} ${w+2} ${h+2}`}>
    {itemParts(item).slice().sort((a,b) => a.bottom+a.z-b.bottom-b.z).map((p,i) => {
      const a = p.width, b = p.depth*0.52, c = p.depth*0.42, d = p.height
      const z = p.z+p.depth/2
      return <g key={i} transform={`translate(${p.x-a/2-z*0.52} ${-p.bottom+(z-depth/2)*0.42})`} fill={p.color ?? item.color}>
        <path d={`M0 0h${a}l${b} ${-c}v${-d}h${-a}l${-b} ${c}Z`}/>
        <path d={`M${a} 0l${b} ${-c}v${-d}l${-b} ${c}Z`} fill="#0004"/>
        <path d={`M0 ${-d}h${a}l${b} ${-c}h${-a}Z`} fill="#fff3"/>
      </g>
    })}
  </svg>
}

export function FurniturePanel({ items, active, placing, onPlace, select, change, remove, editing, inspect, inspecting,
  plan, scale, walls, modular, bathroom, decorate, applyFinish, warning, category, coordinate, linkLamp, lampLinked, lightFull }) {
  const drag = useRef(null)
  const item = items[active]
  const full = items.length >= itemLimit
  const interior = category === "bedroom" || category === "living"
  const decor = category === "decor"
  const mounted = mountedKind(item?.kind)
  const size = category === "furniture" ? 100 : moduleScale(plan, walls, scale)
  const preset = placing?.preset
  const layout = preset ?? roomLayouts[category]?.[placing?.layout]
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
      {categories[category] && <div className="toggle-row furnishing-types" role="group" aria-label="Furniture collection">
        {Object.entries(categories).map(([key,label]) => <button key={key} aria-pressed={category === key}
          onClick={() => select(null,key)}>{label}</button>)}
      </div>}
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
        {hasLamp(item) && <button disabled={!lampLinked && lightFull} onClick={() => linkLamp(active)}>
          <Lightbulb/>{lampLinked ? "Lamp settings" : lightFull ? "Six lights in use" : "Turn on lamp"}
        </button>}
        {scale && !mounted && <FurnitureDimensions key={active + scale.unit} {...{ plan, item, scale }}
          resize={scale => change({ ...item, scale })}/>}
        <div onPointerDown={() => { drag.current = Symbol() }} onPointerUp={() => { drag.current = null }}
          onPointerCancel={() => { drag.current = null }}>
          {mounted === "window" ? <DisplaySlider label="Curtain opening" min={0} max={100} value={item.open}
            onChange={open => update({ open })}/> :
            <DisplaySlider label="Size" min={25} max={200} value={Math.round(item.scale)} onChange={scale => update({ scale })}/>}
          {mounted === "wall" && <DisplaySlider label="Hanging height" min={0} max={100} value={item.elevation}
            onChange={elevation => update({ elevation })}/>}
          {modular && <DisplaySlider label="Unit width" min={60} max={160} value={item.span} onChange={span => update({ span })}/>}
          {!mounted && <DisplaySlider label="Rotation" max={359} unit="°" value={item.rotation} onChange={rotation => update({ rotation })}/>}
        </div>
        {!mounted && <div className="toggle-row">
          <button aria-label="Rotate left 90 degrees" onClick={() => update({ rotation: (item.rotation + 270) % 360 })}><RotateCcw/>90°</button>
          <button aria-label="Rotate right 90 degrees" onClick={() => update({ rotation: (item.rotation + 90) % 360 })}><RotateCw/>90°</button>
        </div>}
        {mounted === "window" && <div className="toggle-row">
          <button aria-pressed={item.open === 0} onClick={() => update({open:0})}>Close curtains</button>
          <button aria-pressed={item.open === 100} onClick={() => update({open:100})}>Open curtains</button>
        </div>}
        <div className="item-colors" role="group" aria-label="Furniture color">
          {(modular ? ["#538076", "#d1a26d", "#38475d", "#ece3d4", "#ac6247", "#383737"] : colors).map(color => <button key={color} style={{ "--chip": color }} aria-label={"Use color " + color}
            aria-pressed={item.color === color} onClick={() => update({ color })}/>)}
          <input type="color" aria-label="Custom furniture color" value={item.color} onChange={e => update({ color: e.target.value })}/>
        </div>
        {modular && <KitchenSettings item={item} update={update} applyFinish={applyFinish}/>}
        {bathroom && <BathSettings {...{ item, update, decorate }}/>}
        {(interior || decor) && <InteriorSettings {...{ item, update, coordinate }}/>}
        {item.kind === "mirror" && <p>Decorative glass with a simulated reflection.</p>}
        <div className="toggle-row">
          <button disabled={full} onClick={() => onPlace(item)}><Copy/>Duplicate</button>
          <button className="remove-wall" onClick={remove}><Trash2/>Delete</button>
        </div>
        <p>{editing ? mounted ? "Drag to another " + mounted + " to reposition." : "Drag to move. Press R to rotate." : "Switch to Edit 2D to move this item."}</p>
      </> : <>
        <p role="status">{full ? "Furniture limit reached. Delete an item to add another." :
          layout ? layout.label + " · " + dimension((sideways ? layout.depth : layout.width)*unit,scale) + " × " +
            dimension((sideways ? layout.width : layout.depth)*unit,scale) + ". Tap the plan to place " +
            layout.pieces.length + (interior ? " pieces." : layout.pieces.length === 1 ? " unit." : " units.") :
          mountedKind(placing?.kind) ? mountTip(placing.kind) :
          placing ? "Tap the plan to place the " + catalog[placing.kind].label.toLowerCase() + "." :
          decor ? "Hang art or mirrors on a wall, fit curtains to a window, or place plants and vases on the floor." :
          bathroom ? "Choose a layout or fixture. Select a placed fixture to style the room." :
          interior ? "Choose a set or a piece. Select placed furniture to change its finishes." :
          modular ? "Choose a layout or a single unit. Select any counter to customize what goes above it." :
          "Choose a piece, then tap the 2D plan to place it."}</p>
        {category !== "furniture" && placing && mountedKind(placing.kind) !== "window" && <>
          {preset && <PresetPreview preset={preset} plan={plan} rotation={placing.rotation}/>}
          {preset && <p>{preset.adjusted ? "Scaled to fit the editor’s size limits. Check dimensions before placing."
            : preset.measured ? "100% preserves the original measurements."
            : "Size estimated from the plans. Check the preview before placing."}</p>}
          {(!preset || preset.min < preset.max) && <DisplaySlider label="Size" min={preset?.min ?? 25} max={preset?.max ?? 200}
            value={Math.round(placing.scale)} onChange={scale => onPlace({ ...placing, scale })}/>}
          {!mountedKind(placing.kind) && <button className="inspect-piece" onClick={() => onPlace({ ...placing, rotation: (placing.rotation + 90) % 360 })}>
            <RotateCw/>Rotate 90° · {placing.rotation}°
          </button>}
        </>}
        {roomLayouts[category] && !preset && <LayoutPicker {...{ items, placing, onPlace, size, category }}/>}
        {!preset && <div className={interior || decor ? "item-grid interior-pieces" : "item-grid"}>
          {Object.entries(catalog).filter(([kind]) => itemCategory(kind) === category).map(([kind, design]) => (
            <button key={kind} disabled={full} aria-pressed={placing?.kind === kind}
              onClick={() => onPlace(placing?.kind === kind ? null : { ...newItem(kind), scale: size })}>
              {interior || decor ? <PieceIcon kind={kind}/> : <svg aria-hidden="true" viewBox={`${-design.width / 2 - 3} ${-design.depth / 2 - 3} ${design.width + 6} ${design.depth + 6}`}>
                <Footprint item={newItem(kind)}/>
              </svg>}
              {design.label}
            </button>
          ))}
        </div>}
      </>}
    </div>
  )
}
