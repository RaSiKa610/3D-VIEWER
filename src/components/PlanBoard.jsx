import { useEffect, useRef, useState } from "react"
import { Maximize, Minus, Plus } from "lucide-react"
import { dragWall, snapPoint, wallLength, wallLimit } from "./floorEditing"
import { placeItem } from "./furniture"
import { FurnitureSymbol } from "./Furniture.jsx"

function Blueprint({ file, width, height }) {
  const image = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    image.current.setAttribute("href", url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <image ref={image} width={width} height={height} preserveAspectRatio="none" opacity="0.58"/>
}

const home = { x: 0.5, y: 0.5, zoom: 1 }
const clamp = n => Math.max(0, Math.min(1, n))

export default function PlanBoard({ plan, walls, selected, select, draw, snapping, showSource, preview, commit, furniture }) {
  const { imageWidth: w, imageHeight: h } = plan
  const [view, setView] = useState(home)
  const [hover, setHover] = useState(null)
  const gesture = useRef(null)
  const svg = useRef(null)
  const size = Math.max(w, h)
  const width = w * 1.12 / view.zoom
  const height = h * 1.12 / view.zoom
  const handle = size * 0.011 / view.zoom
  const active = walls[selected]
  const { items, placing } = furniture

  function zoom(factor, point = view) {
    const next = Math.min(10, Math.max(1, view.zoom * factor))
    if (next === 1) return setView(home)
    const around = key => clamp(point[key] + (view[key] - point[key]) * view.zoom / next)
    setView({ x: around("x"), y: around("y"), zoom: next })
  }

  function position(event, matrix) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
    return { x: p.x / w, y: p.y / h }
  }

  function start(event) {
    if (event.button !== 0 || gesture.current) return
    const matrix = svg.current.getScreenCTM().inverse()
    const point = position(event, matrix)
    const piece = event.target.closest("[data-item]")
    if (placing || (piece && !draw)) {
      if (placing && (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) return
      const itemIndex = placing ? items.length : Number(piece.dataset.item)
      const item = placing ?? items[itemIndex]
      gesture.current = { pointer: event.pointerId, item, matrix, from: point, adding: !!placing }
      svg.current.setPointerCapture(event.pointerId)
      if (!placing) furniture.select(itemIndex)
      else setHover(point)
      return
    }
    const tolerance = snapping ? Math.min(11 * matrix.a, size * 0.028) : 0
    const hit = event.target.closest("[data-wall]")
    const index = hit ? Number(hit.dataset.wall) : null
    const end = Number(hit?.dataset.end) || 0
    if (draw && walls.length >= wallLimit) return
    const from = draw ? snapPoint(point, plan, walls, tolerance) : point
    gesture.current = { pointer: event.pointerId, index, end, matrix, tolerance, from, walls, view, draw,
      startX: event.clientX, startY: event.clientY }
    svg.current.setPointerCapture(event.pointerId)
    if (!draw && hit) select(index)
  }

  function move(event) {
    const g = gesture.current
    if (!g && placing) {
      const point = position(event, svg.current.getScreenCTM().inverse())
      setHover(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 ? point : null)
      return
    }
    if (!g || event.pointerId !== g.pointer) return
    if (g.item) {
      const p = position(event, g.matrix)
      if (g.adding) setHover(p)
      else {
        const offset = { x: g.item.x + p.x - g.from.x, y: g.item.y + p.y - g.from.y }
        g.next = placeItem(plan, g.item, offset)
        furniture.preview(g.next)
      }
      return
    }
    if (!g.moved && Math.hypot(event.clientX - g.startX, event.clientY - g.startY) < 3) return
    g.moved = true
    const point = position(event, g.matrix)
    if (g.draw) {
      const to = snapPoint(point, plan, g.walls, g.tolerance, g.from)
      const wall = { x1: g.from.x, y1: g.from.y, x2: to.x, y2: to.y, thickness: 0.012 }
      g.next = wallLength(wall, plan) >= Math.max(1, g.matrix.a * 4) ? [...g.walls, wall] : null
    } else if (g.index !== null) {
      g.next = dragWall(g.walls, g.index, g.end, g.from, point, plan, g.tolerance)
    } else {
      if (g.view.zoom > 1) setView({ zoom: g.view.zoom,
        x: clamp(g.view.x + g.from.x - point.x), y: clamp(g.view.y + g.from.y - point.y) })
      return
    }
    preview(g.next)
  }

  function finish(event, canceled = false) {
    const g = gesture.current
    if (!g || g.pointer !== event.pointerId) return
    gesture.current = null
    if (g.item) {
      setHover(null)
      furniture.preview(null)
      if (canceled) return
      if (g.adding && placing) furniture.add(placeItem(plan, placing, position(event, g.matrix)))
      else if (g.next) furniture.change(g.next)
      return
    }
    preview(null)
    if (canceled) return
    if (g.next && g.next !== g.walls) commit(g.next, g.draw ? g.walls.length : g.index)
    else if (g.index === null && !g.moved) select(null)
  }

  return (
    <div className="plan-board">
      <svg ref={svg} className={draw || placing ? "drawing" : ""} aria-label="Editable floor plan"
        onPointerLeave={() => setHover(null)}
        viewBox={`${view.x * w - width / 2} ${view.y * h - height / 2} ${width} ${height}`}
        onPointerDown={start} onPointerMove={move} onPointerUp={event => finish(event)}
        onLostPointerCapture={event => finish(event, true)} onPointerCancel={event => finish(event, true)}
        onWheel={event => {
          if (!gesture.current && !event.ctrlKey) zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, position(event, svg.current.getScreenCTM().inverse()))
        }}>
        <defs>
          <pattern id="plan-grid" patternUnits="userSpaceOnUse" width={size / 40} height={size / 40}>
            <path d={`M 0 ${size / 40} V 0 H ${size / 40}`} fill="none" stroke="#383e46" strokeWidth={size / 850}/>
          </pattern>
        </defs>
        <rect width={w} height={h} fill="#1c2025" stroke="#47505a" strokeWidth={size / 900}/>
        <rect width={w} height={h} fill="url(#plan-grid)"/>
        {showSource && plan.source && <Blueprint file={plan.source} width={w} height={h}/>}
        {walls.map(({ x1, x2, y1, y2, thickness, opening }, i) => {
          const dx = (x2 - x1) * w, dy = (y2 - y1) * h
          const length = Math.hypot(dx, dy), weight = thickness * size
          const gap = (opening?.width ?? 0) * length
          const start = (opening?.center ?? 0) * length - gap / 2
          return (
            <g key={i} data-wall={i} className={selected === i ? "selected" : ""}
              transform={`translate(${x1 * w} ${y1 * h}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`}>
              <title>{"Wall " + (i + 1)}</title>
              <path d={opening ? `M0 0 H${start} M${start + gap} 0 H${length}` : `M0 0 H${length}`}
                strokeWidth={weight} stroke="currentColor" fill="none"/>
              {opening && <g transform={`translate(${start} 0)`} stroke="currentColor" fill="none" strokeWidth={Math.min(weight / 4, size / 350)}>
                {opening.kind === "window" ? <rect x="0" y={-weight / 4} width={gap} height={weight / 2}/>
                  : <path d={`M0 0 V${-gap} A${gap} ${gap} 0 0 1 ${gap} 0`} pointerEvents="none"/>}
              </g>}
              <line x2={length} stroke="transparent" strokeWidth={Math.max(weight, 2.2 * handle)}/>
            </g>
          )
        })}
        <g pointerEvents={draw ? "none" : undefined}>
          {items.map((item, index) => <FurnitureSymbol key={index} item={item} index={index}
            selected={furniture.active === index} plan={plan}/>)}
          {placing && hover && <FurnitureSymbol item={placeItem(plan, placing, hover)} plan={plan} preview/>}
        </g>
        {active && !draw && [1, 2].map(end => (
          <circle key={end} data-wall={selected} data-end={end} r={handle}
            cx={active["x" + end] * w} cy={active["y" + end] * h} strokeWidth={handle * 0.33}/>
        ))}
      </svg>
      <div className="plan-zoom">
        <button aria-label="Zoom out" disabled={view.zoom === 1} onClick={() => zoom(1 / 1.4)}><Minus/></button>
        <span>{Math.round(view.zoom * 100)}%</span>
        <button aria-label="Zoom in" disabled={view.zoom === 10} onClick={() => zoom(1.4)}><Plus/></button>
        <button aria-label="Fit floor plan" title="Fit floor plan" onClick={() => setView(home)}><Maximize/></button>
      </div>
    </div>
  )
}
