import { useRef, useState } from "react"
import { Check } from "lucide-react"
import { lightLimit, wallLight } from "./floorLighting"
import { snapFixture } from "./lightMounts"
import { placementError, placementFrame, placementPoint } from "./lightPlacement"

// Keep the pointer preview in the DOM. Moving a mouse or finger doesn't
// change the light list, orbit camera, undo history or GPU shadow maps.
export default function LightPlacement({ mode, selected, lighting, plan, walls, materials, ceiling, onPlace, done }) {
  const pointer = useRef(null), marker = useRef(null)
  const [message, setMessage] = useState("")
  const moving = mode === "move" ? selected : null
  const kind = moving === null ? mode : lighting.lights[moving]?.kind
  const mounted = wallLight(kind)
  const full = moving === null && lighting.lights.length >= lightLimit
  const size = Math.max(plan.imageWidth, plan.imageHeight)
  const dimensions = { width: 500 * plan.imageWidth / size, depth: 500 * plan.imageHeight / size }

  function preview(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const cursor = placementPoint(event.clientX, event.clientY, rect, dimensions)
    const snap = mounted && cursor ? snapFixture(cursor, kind, plan, walls) : null
    const point = snap?.point ?? cursor
    const error = mounted && !snap ? "Tap near a clear wall, away from windows and doors." :
      placementError(point, { plan, walls, materials, lighting, moving, ceiling, kind, snap })
    const frame = placementFrame(rect.width,rect.height,dimensions)
    const node = marker.current
    node.hidden = false
    node.style.left = (snap ? frame.left + frame.width*point.x : event.clientX - rect.left) + "px"
    node.style.top = (snap ? frame.top + frame.height*point.y : event.clientY - rect.top) + "px"
    node.classList.toggle("blocked", !!error)
    return { point, error, mount: snap?.mount ?? (kind === "chandelier" ? { kind } : {}) }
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
        const { point, error, mount } = preview(event)
        cancel()
        if (error) return setMessage(error)
        onPlace(null, point.x, point.y, mount)
      }}>
      <span className="light-aim" hidden ref={marker}/>
    </div>
    <div className="placement-bar">
      <span role="status">{full ? "All six lights placed." : message ||
        (mounted ? "Tap beside a wall" : moving === null ? "Tap to add lights" : "Tap to move light " + (moving + 1))}</span>
      <button onClick={done}><Check/>Done</button>
    </div>
  </>
}
