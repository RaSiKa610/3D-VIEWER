import { Check, RotateCcw } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import { editSlot, emptyEdits, resetPart, slotKey } from "./materials"

const swatches = [
  ["Porcelain", "#eee6d7"], ["Graphite", "#454955"], ["Tangerine", "#ff681c"],
  ["Cherry", "#e93855"], ["Violet", "#9b72ed"], ["Cobalt", "#397aff"], ["Jade", "#16b995"],
]
const finishes = [
  ["Matte", 0.9, 0], ["Satin", 0.35, 0.1], ["Metal", 0.23, 1],
]

function ColorField({ color, change }) {
  const [draft, setDraft] = useState(null)
  const gesture = useRef(null)
  const invalid = draft !== null && !/^#?[\da-f]{6}$/i.test(draft)
  return (
    <>
      <div className="color-field">
        <input aria-label="Color picker" type="color" value={color}
          onClick={() => { gesture.current = Symbol() }} onChange={e => change(e.target.value, gesture.current)}/>
        <input aria-label="Hex color" type="text" spellCheck={false} maxLength={7}
          aria-invalid={invalid} value={draft ?? color.toUpperCase()}
          onFocus={e => { gesture.current = Symbol(); e.target.select() }}
          onChange={e => {
            const value = e.target.value
            setDraft(value)
            if (/^#?[\da-f]{6}$/i.test(value)) change("#" + value.replace("#", "").toLowerCase(), gesture.current)
          }}
          onKeyDown={e => { if (e.key === "Enter") e.target.blur() }} onBlur={() => setDraft(null)}/>
      </div>
      <div className="finish-colors" role="group" aria-label="Color swatches">
        {swatches.map(([name, hex]) => (
          <button key={name} aria-label={name} title={name} aria-pressed={color === hex}
            style={{ "--swatch": hex }} onClick={() => change(hex)}/>
        ))}
      </div>
    </>
  )
}

export default function MaterialEditor({ selected, edits, setEdits, onSlot, onDone }) {
  const panel = useRef(null)
  const gesture = useRef(null)
  const { mesh, name, slot, materials } = selected
  const source = materials[slot]
  const edit = edits.values.get(slotKey(mesh, slot))
  const color = edit?.color ?? "#" + source.color.getHexString()
  const roughness = edit?.roughness ?? source.roughness ?? 0.5
  const metalness = edit?.metalness ?? source.metalness ?? 0
  function change(patch, group) {
    if (patch.color === color) return
    if (patch.roughness === roughness && patch.metalness === metalness &&
        (source.isMeshStandardMaterial || edit?.roughness !== undefined)) return
    setEdits(current => editSlot(current, mesh, slot, patch), patch.color ? "color change" : "finish change", group)
  }
  const changed = edits.targets.some(target => target.mesh === mesh)

  useLayoutEffect(() => {
    panel.current.scrollIntoView({ block: "start" })
  }, [mesh])

  return (
    <section ref={panel} className="material-editor" aria-label="Material editor">
      <div className="finish-paint">
        <div className="finish-heading">
          <div><h2>Material</h2><strong title={name}>{name}</strong></div>
          <button className="measure-toggle" onClick={onDone}><Check/>Done</button>
        </div>
        {materials.length > 1 && (
          <select aria-label="Material slot" value={slot} onChange={e => onSlot(Number(e.target.value))}>
            {materials.map((material, i) => (
              <option key={i} value={i}>{i + 1} · {material.name || "Material"}</option>
            ))}
          </select>
        )}
        <ColorField key={slotKey(mesh, slot)} color={color} change={(color, group) => change({ color }, group)}/>
        {(source.map || source.vertexColors) && <p>Color tints the existing texture or vertex colors.</p>}
      </div>
      <div className="finish-surface">
        <div className="toggle-row" role="group" aria-label="Finish presets">
          {finishes.map(([label, r, m]) => (
            <button key={label} aria-pressed={roughness === r && metalness === m}
              onClick={() => change({ roughness: r, metalness: m })}>{label}</button>
          ))}
        </div>
        {[["Roughness", roughness], ["Metalness", metalness]].map(([label, value]) => (
          <label key={label} className="spread-control">
            <span>{label} <b aria-hidden="true">{Math.round(value * 100)}%</b></span>
            <input type="range" min="0" max="100" value={Math.round(value * 100)}
              onPointerDown={() => { gesture.current = Symbol() }}
              onKeyDown={e => { if (!e.repeat) gesture.current = Symbol() }}
              aria-valuetext={Math.round(value * 100) + "%"} onChange={e => {
                const next = e.target.valueAsNumber / 100
                change(label === "Roughness" ? { roughness: next, metalness } : { roughness, metalness: next }, gesture.current)
              }}/>
          </label>
        ))}
        <div className="finish-reset">
          <button disabled={!changed} onClick={() => setEdits(resetPart(edits, mesh), "reset part")}><RotateCcw/>Reset part</button>
          <button disabled={!edits.targets.length} onClick={() => setEdits(emptyEdits(), "reset materials")}>Reset all materials</button>
        </div>
      </div>
    </section>
  )
}
