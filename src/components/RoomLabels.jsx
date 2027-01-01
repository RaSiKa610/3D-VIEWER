import { useState } from "react"
import { Check, RotateCcw } from "lucide-react"
import { nameLength } from "./roomLabels"

const commonNames = ["Living Room", "Bedroom", "Kitchen", "Dining Room", "Office", "Bathroom", "Hallway", "Balcony", "Garage"]

function RoomName({ row, rename, full }) {
  const [text, setText] = useState(row.name)
  const next = text.trim()
  return <>
    <form className="dimension-form" onSubmit={event => {
      event.preventDefault()
      if (next && !full && next !== row.name) rename(next)
    }}>
      <label>Room name
        <input value={text} list="room-suggestions" maxLength={nameLength} onFocus={e => e.target.select()}
          onChange={e => setText(e.target.value)}/>
      </label>
      <datalist id="room-suggestions">{commonNames.map(name => <option key={name} value={name}/>)}</datalist>
      <button disabled={!next || next === row.name || full}><Check/>Apply</button>
    </form>
    {row.pins.length > 0 && <button className="room-reset" onClick={() => rename("")}>
      <RotateCcw/>Use automatic name · {row.auto}
    </button>}
    {full && <p role="alert">Reset a custom name before adding another.</p>}
  </>
}

export function RoomPanel({ rows, active, pick, rename, show, toggle, scale, result, names, clearHidden }) {
  const row = rows[active]
  const hidden = names.length - rows.reduce((n, r) => n + r.pins.length, 0)
  return <div className="tool-group room-editor plan-options">
    <div className="measure-heading">
      <h2>Rooms · {rows.length}</h2>
      <label><input type="checkbox" checked={show} onChange={toggle}/>Show labels</label>
    </div>
    {!result ? <p role="status">Too many wall crossings to detect rooms.</p> :
      (!row || result.open) && <p>Connect wall endpoints to close each room. Doors and windows can stay in place.</p>}
    {row && <>
      <select aria-label="Selected room" value={active} onChange={e => pick(Number(e.target.value))}>
        {rows.map((r, i) => <option key={i} value={i}>{i + 1} · {r.name} · {r.area}</option>)}
      </select>
      <RoomName key={active + ":" + row.name} row={row} rename={rename}
        full={!row.label || (!row.pins.length && names.length >= 500)}/>
      <div className="room-total"><h2>Area</h2><strong>{row.area}</strong></div>
      <div className="scale-line">Width × depth <b>{row.size}</b></div>
      <p>Dimensions use the outer spans of the wall centerlines. {!scale && "Set the scale in Measure for metres or feet."}</p>
      <p>Names follow the furniture until you apply your own. Select a label or choose a room from the list.</p>
    </>}
    {hidden > 0 && <button onClick={clearHidden}>Clear unmatched names ({hidden})</button>}
  </div>
}

export function RoomTags({ tags, ref }) {
  if (!tags) return null
  const { rows, active, pick } = tags
  const order = rows.map((_, i) => i)
  if (active > 0) order.unshift(...order.splice(active, 1))
  const Tag = pick ? "button" : "div"
  return <div className="room-tags" ref={ref}>
    {order.map(i => {
      const { label, name, size, area } = rows[i]
      if (!label) return null
      const title = name + " · " + size + " · " + area
      return <Tag key={i} className="room-badge" data-x={label.x} data-y={label.y}
        title={title} aria-label={title} aria-pressed={pick ? i === active : undefined}
        onClick={pick ? () => pick(i) : undefined}>
        <b>{i + 1}</b><strong>{name}</strong><small>{size}</small>
      </Tag>
    })}
  </div>
}
