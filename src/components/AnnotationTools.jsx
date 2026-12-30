import { useLayoutEffect, useRef, useState } from "react"
import { Pencil, Trash2 } from "lucide-react"

const colors = [
  ["Orange", "#ff945f"], ["Sky", "#74ccff"], ["Mint", "#65e3bc"], ["Rose", "#ff8dae"],
]

function LabelForm({ draft, onSave, onCancel }) {
  const [title, setTitle] = useState(draft.title)
  const [note, setNote] = useState(draft.note)
  const [color, setColor] = useState(draft.color || colors[0][1])
  const form = useRef(null)
  useLayoutEffect(() => {
    form.current.scrollIntoView({ block: "nearest" })
    form.current.elements.labelText.focus({ preventScroll: true })
  }, [])

  return (
    <form ref={form} className="label-form" onSubmit={event => {
      event.preventDefault()
      if (title.trim()) onSave({ ...draft, title: title.trim(), note: note.trim(), color })
    }}>
      <input name="labelText" aria-label="Label text" placeholder="Label this point" maxLength={48}
        required value={title} onChange={e => setTitle(e.target.value)}/>
      <textarea aria-label="Annotation note" rows={2} placeholder="Add a note (optional)" maxLength={400}
        value={note} onChange={e => setNote(e.target.value)}/>
      <div className="label-actions">
        <div className="finish-colors" role="group" aria-label="Pin color">
          {colors.map(([name, hex]) => (
            <button type="button" key={hex} title={name} aria-label={name} aria-pressed={color === hex}
              style={{ "--swatch": hex }} onClick={() => setColor(hex)}/>
          ))}
        </div>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button className="save-label" disabled={!title.trim()}>Save</button>
      </div>
    </form>
  )
}

export default function AnnotationTools({ labels, draft, onEdit, onSave, onDelete, onCancel }) {
  if (draft) return <LabelForm draft={draft} onSave={onSave} onCancel={onCancel}/>
  return (
    <div className="annotation-list">
      <p>Click a surface to add a label. Drag to rotate.</p>
      {labels.map((label, index) => (
        <div key={label.id} className="annotation-row">
          <button aria-label={"Edit " + label.title} onClick={() => onEdit(label)}>
            <b style={{ background: label.color }}>{index + 1}</b>
            <span>{label.title}{label.note && <small>{label.note}</small>}</span><Pencil/>
          </button>
          <button aria-label={"Delete " + label.title} title="Delete label" onClick={() => onDelete(label.id)}>
            <Trash2/>
          </button>
        </div>
      ))}
    </div>
  )
}
