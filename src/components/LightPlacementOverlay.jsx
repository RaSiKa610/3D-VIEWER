import { useRef, useState } from "react"
import { Check } from "lucide-react"
import { lightLimit } from "./floorLighting"
import { placementError, placementPoint } from "./lightPlacement"

// Keep the pointer preview in the DOM. Moving a mouse or finger doesn't
// change the light list, orbit camera, undo history or GPU shadow maps.
export default function LightPlacement({ mode, selected, lighting, plan, walls, materials, ceiling, onPlace, done }) {
  const pointer = useRef(null), marker = useRef(null)
  const [message, setMessage] = useState("")
  const moving = mode === "move" ? selected : null
  const full = moving === null && lighting.lights.length >= lightLimit
  const size = Math.max(plan.imageWidth, plan.imageHeight)
  const dimensions = { width: 500 * plan.imageWidth / size, depth: 500 * plan.imageHeight / size }

  function preview(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const point = placementPoint(event.clientX, event.clientY, rect, dimensions)
    const error = placementError(point, { plan, walls, materials, lighting, moving, ceiling })
    const node = marker.current
    node.hidden = false
    node.style.left = event.clientX - rect.left + "px"
    node.style.top = event.clientY - rect.top + "px"
    node.classList.toggle("blocked", !!error)
    return { point, error }
  }
  function cancel() {
    pointer.current = null
    marker.current.hidden = true
  }
  return <>
    <div className="light-placement" aria-label="Top view for light placement"
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || full) return
        pointer.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        setMessage("")
        preview(event)
      }}
      onPointerMove={event => {
        if (!full && event.isPrimary && (pointer.current === null || pointer.current === event.pointerId)) preview(event)
      }}
      onPointerLeave={() => { if (pointer.current === null) marker.current.hidden = true }}
      onPointerCancel={event => { if (pointer.current === event.pointerId) cancel() }}
      onLostPointerCapture={event => { if (pointer.current === event.pointerId) cancel() }}
      onPointerUp={event => {
        if (event.pointerId !== pointer.current) return
        const { point, error } = preview(event)
        cancel()
        if (error) return setMessage(error)
        onPlace(null, point.x, point.y)
      }}>
      <span className="light-aim" hidden ref={marker}/>
    </div>
    <div className="placement-bar">
      <span role="status">{full ? "All six lights placed." : message ||
        (moving === null ? "Tap to add lights" : "Tap to move light " + (moving + 1))}</span>
      <button onClick={done}><Check/>Done</button>
    </div>
  </>
}
