import { Eye, EyeOff, Palette, Scan, Undo2 } from "lucide-react"

export default function PartTools({ parts, count, selected, onChange, onEdit }) {
  const { hidden, isolated } = parts
  const canHide = !isolated && selected && hidden.length < count - 1
  if (!selected && !isolated && !hidden.length) return null

  return (
    <div className="part-tools" role="group" aria-label="Part tools">
      {selected && <button className="edit-material" onClick={onEdit}><Palette/>Material</button>}
      {canHide && (
        <div>
          <button onClick={() => onChange({ ...parts, hidden: [...hidden, selected] })}>
            <EyeOff/>Hide
          </button>
          <button onClick={() => onChange({ ...parts, isolated: selected })}>
            <Scan/>Isolate
          </button>
        </div>
      )}
      {isolated ? (
        <div>
          <span role="status" title={isolated.name}>Isolated · {isolated.name}</span>
          <button onClick={() => onChange({ ...parts, isolated: null })}>Exit isolation</button>
        </div>
      ) : hidden.length > 0 && (
        <div>
          <span role="status">{hidden.length} hidden</span>
          <button aria-label="Undo hide" title={`Restore ${hidden.at(-1).name}`}
            onClick={() => onChange({ ...parts, hidden: hidden.slice(0, -1) })}><Undo2/></button>
        </div>
      )}
      {hidden.length > 0 && (
        <button onClick={() => onChange({ hidden: [], isolated: null })}><Eye/>Show all</button>
      )}
    </div>
  )
}
