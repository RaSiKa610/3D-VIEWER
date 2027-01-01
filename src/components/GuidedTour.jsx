import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Footprints, Pause, Play, RotateCcw } from "lucide-react"
import { planTour, stopDuration, tourPose } from "./guidedTour.js"
import { createStairViews } from "./stairTravel.js"
import "./guidedTour.css"

function TourMap({ stop, plan, walls, marker }) {
  const { imageWidth: w, imageHeight: h } = plan
  const unit = Math.max(w, h) / 500
  return <svg className="tour-map" viewBox={`0 0 ${w} ${h}`} aria-label="Tour location" role="img">
    {stop.rings && <path fill="#ff87383d" fillRule="evenodd" d={stop.rings.map(ring =>
      "M" + ring.map(p => p.x + "," + p.y).join("L") + "Z").join("")}/>}
    <path fill="none" stroke="#d0d5db" strokeWidth={4 * unit} strokeLinecap="round"
      d={walls.map(p => `M${p.x1*w} ${p.y1*h}L${p.x2*w} ${p.y2*h}`).join("")}/>
    <g transform={`scale(${unit})`}>
      <g ref={marker}>
        <path d="M0 0 L-53 -70 Q0 -100 53 -70 Z" fill="#ff8c4c88"/>
        <circle r="12" fill="#ff7639" stroke="white" strokeWidth="4"/>
      </g>
    </g>
  </svg>
}

export default function GuidedTour({ levels, active, imageWidth, imageHeight, scale, flights, ceilingFinish,
  bridge, travel, explore }) {
  const plan = useMemo(() => ({ imageWidth, imageHeight }), [imageWidth, imageHeight])
  const route = useMemo(() => planTour(levels, plan, scale), [levels, plan, scale])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [finished, setFinished] = useState(false)
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  const marker = useRef(null), progress = useRef(null), veil = useRef(null)
  const view = useRef(null), elapsed = useRef(0), position = useRef(null)
  const stop = route[index]
  const floorView = route.find(s => s.floor === active)
  const last = index === route.length - 1

  const jump = useCallback((next, play) => {
    if (!route[next]) return
    elapsed.current = 0
    setIndex(next)
    setFinished(false)
    setPlaying(play)
  }, [route])
  const toggle = useCallback(() => {
    if (finished) jump(0, true)
    else setPlaying(value => !value)
  }, [finished, jump])

  useEffect(() => {
    if (stop && stop.floor !== active) travel(null, stop.floor)
  }, [active, stop, travel])

  // Reuse the first-person renderer for all stops on the same floor.
  useEffect(() => {
    if (!floorView || !bridge.current) return
    const current = bridge.current(floorView, scene => createStairViews(scene, flights, levels, plan, ceilingFinish))
    view.current = current
    current.feed.tour = {
      restart() {
        // Wait for the first room's camera pose before capturing any frames.
        current.feed.ready = false
        jump(0, true)
      },
      pause: () => setPlaying(false),
    }
    return () => {
      current.feed.tour = null
      view.current = null
      current.stop()
    }
  }, [floorView, bridge, flights, levels, plan, ceilingFinish, jump])

  useEffect(() => {
    if (!stop || stop.floor !== active || !view.current) return
    view.current.feed.recording?.pause(!playing)
    let frame, previous
    function paint() {
      const fraction = elapsed.current / stopDuration
      const point = tourPose(stop, fraction, reduced)
      position.current = point
      marker.current.setAttribute("transform", `translate(${point.x} ${point.z}) rotate(${point.heading * 180 / Math.PI})`)
      progress.current.style.transform = "scaleX(" + fraction + ")"
      const fade = Math.min(elapsed.current, last ? Infinity : stopDuration - elapsed.current)
      const opacity = reduced || !playing ? 0 : Math.max(0, 1 - fade / 300)
      veil.current.style.opacity = opacity
      view.current.pose(point, opacity)
    }
    function tick(now) {
      if (previous != null) elapsed.current = Math.min(stopDuration, elapsed.current + Math.min(100, now - previous) * speed)
      previous = now
      paint()
      if (elapsed.current < stopDuration) frame = requestAnimationFrame(tick)
      else if (!last) jump(index + 1, true)
      else {
        view.current.feed.recording?.stop()
        setPlaying(false)
        setFinished(true)
      }
    }
    paint()
    if (playing) frame = requestAnimationFrame(tick)
    return () => { if (frame != null) cancelAnimationFrame(frame) }
  }, [active, stop, playing, speed, reduced, index, last, jump])

  useEffect(() => {
    function shortcut(e) {
      if (e.target.closest?.("dialog")) return
      if (e.altKey || e.metaKey || e.ctrlKey || /SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return
      if (e.code === "ArrowRight" && !last) jump(index + 1, playing)
      else if (e.code === "ArrowLeft" && index) jump(index - 1, playing)
      else if (e.code === "Space" && !e.repeat && e.target.tagName !== "BUTTON") toggle()
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [jump, toggle, last, playing, index])

  if (!stop) return <div className="tour-empty" role="status">
    No clear viewpoints. Exit the tour and leave some open space inside the rooms.
  </div>
  const playLabel = finished ? "Replay tour" : playing ? "Pause tour" : "Resume tour"
  const Control = finished ? RotateCcw : playing ? Pause : Play
  return <div className="guided-tour" aria-label="Guided house tour">
    <div className="tour-veil" ref={veil}/>
    <TourMap stop={stop} plan={plan} walls={levels[stop.floor].walls} marker={marker}/>
    <div className="tour-dock">
      <div className="tour-info" aria-live="polite" aria-atomic="true">
        <span>{finished ? "Tour complete" : "Stop " + (index + 1) + " of " + route.length} · Floor {stop.floor + 1}</span>
        <strong title={stop.name}>{stop.name}</strong>
        {stop.area && <small>{stop.area}</small>}
      </div>
      <div className="tour-progress"><div ref={progress}/></div>
      <div className="tour-controls">
        <button disabled={!index} aria-label="Previous stop" title="Previous stop" onClick={() => jump(index - 1, playing)}><ChevronLeft/></button>
        <button aria-label={playLabel} title={playLabel} className="tour-play" onClick={toggle}><Control/></button>
        <button disabled={last} aria-label="Next stop" title="Next stop" onClick={() => jump(index + 1, playing)}><ChevronRight/></button>
        <select aria-label="Tour speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
        <select aria-label="Jump to room" value={index} onChange={e => jump(Number(e.target.value), playing)}>
          {route.map((s, i) => <option key={i} value={i}>{i + 1} · {s.name} · Floor {s.floor + 1}</option>)}
        </select>
        <button className="tour-explore" disabled={active !== stop.floor} onClick={() => explore(position.current)}>
          <Footprints/>Walk here
        </button>
      </div>
    </div>
  </div>
}
