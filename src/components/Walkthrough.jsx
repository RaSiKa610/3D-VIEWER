import { useEffect, useEffectEvent, useMemo, useRef } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, DoorOpen, RotateCcw } from "lucide-react"
import { createWalkWorld } from "./walkWorld"
import { roomAt } from "./planFinishes"
import { walkInput } from "./walkInput"
import { createStairViews, prepareStairTravel } from "./stairTravel"
import "./walkthrough.css"

const pad = [
  ["KeyW", "Move forward", <ArrowUp/>], ["KeyA", "Move left", <ArrowLeft/>],
  ["KeyS", "Move backward", <ArrowDown/>], ["KeyD", "Move right", <ArrowRight/>],
]

export default function Walkthrough({ walls, furniture, imageWidth, imageHeight, rooms, labels, scale, bridge, demo,
  flights, levels, ceilingFinish, travel, arrival }) {
  const world = useMemo(() => createWalkWorld({ walls, furniture, imageWidth, imageHeight, rooms, scale, flights }),
    [walls, furniture, imageWidth, imageHeight, rooms, scale, flights])
  const marker = useRef(null), action = useRef(null), notice = useRef(null), controller = useRef(null)
  const hud = useRef(null), location = useRef(null)
  const showLocation = useEffectEvent(({ x, z }) => {
    if (!location.current) return
    const index = roomAt(rooms, x * imageWidth / world.width, z * imageHeight / world.depth)
    const title = labels[index]?.name ?? ""
    if (location.current.textContent !== title) location.current.textContent = title
  })
  // Lighting edits replace the levels array but must not reset the walk.
  const prepare = useEffectEvent(flight =>
    prepareStairTravel(world, flight, levels, { imageWidth, imageHeight }, scale))
  const buildViews = useEffectEvent(scene =>
    createStairViews(scene, flights, levels, { imageWidth, imageHeight }, ceilingFinish))
  useEffect(() => {
    if (!world || !bridge.current) return
    const view = bridge.current(world, scene => buildViews(scene))
    const { player } = world
    const panel = hud.current, status = notice.current
    let timer, frame
    function message(text) {
      clearTimeout(timer)
      notice.current.textContent = text
      timer = setTimeout(() => { notice.current.textContent = "" }, 2100)
    }
    function pose(point) {
      view.pose(point)
      marker.current.setAttribute("transform", `translate(${point.x} ${point.z}) rotate(${point.heading * 180 / Math.PI})`)
    }
    function refresh() {
      pose(player)
      showLocation(player)
      const stair = world.nearbyStair()
      const door = !stair && world.nearbyDoor()
      action.current.hidden = !door && !stair
      if (door || stair) {
        const text = stair ? (stair.up ? "Up" : "Down") + " to Floor " + (stair.destination + 1)
          : door.frame.options.angle >= 85 ? "Close door" : "Open door"
        const label = action.current.querySelector("span")
        if (label.textContent !== text) label.textContent = text
      }
    }
    function climb(flight) {
      const path = prepare(flight)
      if (path.error) return message(path.error)
      const finish = () => travel(path.end, flight.destination)
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish()
      input.dispose()
      controller.current = null
      action.current.hidden = true
      clearTimeout(timer)
      panel.classList.add("on-stairs")
      status.style.setProperty("--progress", 0)
      status.textContent = (flight.up ? "Going up" : "Going down") + " to Floor " + (flight.destination + 1)
      let start
      function tick(now) {
        start ??= now
        const elapsed = now - start
        pose(path.pose(elapsed))
        status.style.setProperty("--progress", Math.min(1, elapsed / path.duration))
        if (elapsed >= path.duration) finish()
        else frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    function toggle() {
      const stair = world.nearbyStair()
      if (stair) return climb(stair)
      if (!world.nearbyDoor()) return message("Move closer to a door")
      if (!world.toggleDoor()) return message("Step clear of the door")
      view.doors()
      refresh()
    }
    function reset() {
      const placed = arrival ? world.reset(arrival.x, arrival.z, arrival.heading)
        : demo === "stairs" ? world.arrive(flights[0]?.stair)
        : demo === "door" && world.reset(225, 248.75, Math.PI / 2)
      if (placed && arrival?.pitch != null) player.pitch = arrival.pitch
      if (!placed && !world.reset()) {
        return message("Start blocked. Choose a spot on the map")
      }
      refresh()
    }
    const input = walkInput(world, view.canvas, refresh, toggle)
    controller.current = {
      toggle, reset, hold: input.hold,
      jump(x, z) {
        if (!world.relocate(x, z)) return message("Choose clear floor space")
        refresh()
      },
      step(code) {
        world.move((code === "KeyW") - (code === "KeyS"), (code === "KeyD") - (code === "KeyA"), 0.08)
        refresh()
      },
    }
    reset()
    return () => {
      clearTimeout(timer)
      if (frame != null) cancelAnimationFrame(frame)
      panel.classList.remove("on-stairs")
      status.textContent = ""
      controller.current = null
      input.dispose()
      view.stop()
    }
  }, [bridge, world, demo, arrival, travel, flights, ceilingFinish])

  if (!world) return <div className="walk-empty" role="status">No clear starting point. Check the scale or make more floor space.</div>
  const { width, depth } = world
  function jump(event) {
    const svg = event.currentTarget
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const { x, y } = point.matrixTransform(svg.getScreenCTM().inverse())
    controller.current?.jump(x, y)
  }
  return <div className="walk-hud" ref={hud} aria-label="Walkthrough controls">
    <div className="walk-map">
      <svg viewBox={`-8 -8 ${width + 16} ${depth + 16}`} onClick={jump} role="img"
        aria-label="Location and facing direction. Tap clear floor space to move.">
        {world.boxes.map((b, i) => b.y > b.height / 2 ? null : <rect key={i}
          transform={`translate(${b.x} ${b.z}) rotate(${-b.angle * 180 / Math.PI})`}
          x={-b.length / 2} y={-b.thickness / 2} width={b.length} height={Math.max(3, b.thickness)} fill="#e3e5e7"/>)}
        {world.footprints.map((p, i) => <rect key={i} x={-p.w} y={-p.d} width={2 * p.w} height={2 * p.d}
          transform={`translate(${p.x} ${p.z}) rotate(${-Math.atan2(p.s, p.c) * 180 / Math.PI})`} rx="4" fill="#636a72"/>)}
        {world.openings.map(o => o.kind === "door" && <circle key={o.index + ":" + o.slot} cx={o.x} cy={o.z} r="6" fill="#ffab7d"/>)}
        {flights?.map(f => <g key={f.destination} transform={`translate(${f.x} ${f.z}) rotate(${f.stair.rotation})`}>
          <rect x={-f.run / 2} y={-f.width / 2} width={f.run} height={f.width} fill="#364556" stroke="#90cdff" strokeWidth="3"/>
          <path transform={`scale(${f.up ? 1 : -1} 1)`} d="M-16 0H16M8 -7L16 0L8 7" stroke="white" strokeWidth="4" fill="none"/>
        </g>)}
        <g ref={marker}>
          <path d="M0 0 L-48 -68 Q0 -94 48 -68 Z" fill="#ff793e" fillOpacity=".38"/>
          <path d="M0 -25 L16 15 L0 9 L-16 15Z" fill="#ff7139" stroke="white" strokeWidth="4" strokeLinejoin="round"/>
        </g>
      </svg>
      {labels && <strong ref={location} className="walk-room" role="status"/>}
      <span>Tap map to move</span>
    </div>
    <div className="walk-pad">
      {pad.map(([code, label, icon]) => <button key={code} aria-label={label}
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          controller.current?.hold(e.pointerId, code)
        }}
        onLostPointerCapture={e => controller.current?.hold(e.pointerId)}
        onClick={e => { if (e.detail === 0) controller.current?.step(code) }}>
        {icon}
      </button>)}
    </div>
    <button className="walk-door" ref={action} hidden onClick={() => controller.current?.toggle()}>
      <DoorOpen/><span>Open door</span><kbd>E</kbd>
    </button>
    <div className="walk-notice" role="status" ref={notice}/>
    <div className="walk-help"><span>WASD to move · </span>Drag to look<span> · ← → to turn · Esc to exit</span></div>
    <button className="walk-reset" aria-label="Return to start" title="Return to start" onClick={() => controller.current?.reset()}>
      <RotateCcw/>
    </button>
  </div>
}
