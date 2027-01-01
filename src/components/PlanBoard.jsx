import { useEffect, useRef, useState } from "react"
import { Maximize, Minus, Plus } from "lucide-react"
import { dragWall, snapPoint, wallLength, wallLimit } from "./floorEditing"
import { placeItem } from "./furniture"
import { FurnitureSymbol } from "./Furniture.jsx"
import { dimension } from "./planMeasurements"
import SurfaceDrawing from "./SurfaceDrawing"
import OpeningSymbol from "./OpeningSymbol"
import { leftEdge, moveOpening, wallDashes, wallOpenings } from "./wallOpenings"
import { originalWall } from "./planFinishes"
import { constrainStair } from "./stairs"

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

function MeasurementLabels({ walls, selected, scale, plan, rooms, traced, pixel, showAll, showSelected }) {
  const occupied = []
  const labels = []
  function label(key, x, y, text, angle, color, available = Infinity) {
    const width = (text.length * 6.8 + 14) * pixel, height = 21 * pixel
    if (width > available) return
    const dx = (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2
    const dy = (Math.abs(Math.sin(angle)) * width + Math.abs(Math.cos(angle)) * height) / 2
    if (occupied.some(b => Math.abs(x - b.x) < dx + b.dx && Math.abs(y - b.y) < dy + b.dy)) return
    occupied.push({ x, y, dx, dy })
    labels.push(<g key={key} transform={`translate(${x} ${y}) rotate(${angle * 180 / Math.PI})`}>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={pixel * 5}
        fill="#14171bf5" stroke={color} strokeWidth={pixel * 0.75}/>
      <text fill={color} y={pixel * 4} fontSize={pixel * 11.5} fontWeight={700} textAnchor="middle">{text}</text>
    </g>)
  }
  function wallLabel(wall, i) {
    const dx = (wall.x2 - wall.x1) * plan.imageWidth, dy = (wall.y2 - wall.y1) * plan.imageHeight
    const x = (wall.x1 + wall.x2) * plan.imageWidth / 2, y = (wall.y1 + wall.y2) * plan.imageHeight / 2
    const length = Math.hypot(dx, dy)
    const angle = dx < 0 ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx)
    label(i, x, y, dimension(length, scale), angle, i === selected ? "#ffab73" : "#b4dcfc",
      i === selected ? Infinity : length - 8 * pixel)
  }
  if (showSelected && walls[selected]) wallLabel(walls[selected], selected)
  traced.forEach(({ label: p, area }, i) => {
    if (p) label("trace" + i, p.x, p.y, dimension(area, scale, 2), 0, "#ffbb80")
  })
  rooms?.forEach(({ label: p, area }, i) => {
    if (!p || p.height < 29 * pixel) return
    const text = dimension(area, scale, 2)
    label("room" + i, p.x, p.y, text, 0, "#a7ebc9", p.width + 8 * pixel)
  })
  if (showAll) walls.forEach((wall, i) => {
    if (i !== selected && labels.length < 100) wallLabel(wall, i)
  })
  return <g pointerEvents="none">{labels}</g>
}

export default function PlanBoard({ plan, walls, selected, select, activeSlot, draw, snapping, showSource, preview, commit,
  furniture, measuring, scale, rooms, lengths, trace, addPoint, finishArea, traced, materials,
  flights = [], editStair, moveStair }) {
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
  const [viewport, setViewport] = useState(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setViewport(entry.contentRect))
    observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])
  const pixel = viewport?.width && viewport.height ? Math.max(width / viewport.width, height / viewport.height) : 0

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
    if (!measuring && !materials && !draw && !placing && event.target.closest("[data-stair]")) {
      const stair = flights.find(f => f.up).stair
      gesture.current = { pointer: event.pointerId, matrix, from: point, stair, token: Symbol() }
      svg.current.setPointerCapture(event.pointerId)
      editStair()
      return
    }
    const piece = event.target.closest("[data-item]")
    if (!measuring && !materials && (placing || (piece && !draw))) {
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
    const hit = trace ? null : event.target.closest("[data-wall]")
    const index = hit ? Number(hit.dataset.wall) : null
    if (materials && hit) return materials.onPick(index)
    if (measuring && hit) return select(index)
    const end = Number(hit?.dataset.end) || 0
    const slot = event.target.closest("[data-opening]")?.dataset.opening
    if (draw && walls.length >= wallLimit) return
    const from = draw ? snapPoint(point, plan, walls, tolerance) : point
    gesture.current = { pointer: event.pointerId, index, end, matrix, tolerance, from, walls, view, draw,
      slot: slot == null ? null : Number(slot),
      startX: event.clientX, startY: event.clientY }
    svg.current.setPointerCapture(event.pointerId)
    if (!draw && hit) select(index, gesture.current.slot)
  }

  function move(event) {
    const g = gesture.current
    if (!g && placing) {
      const point = position(event, svg.current.getScreenCTM().inverse())
      setHover(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 ? point : null)
      return
    }
    if (!g || event.pointerId !== g.pointer) return
    if (g.stair) {
      const p = position(event, g.matrix)
      moveStair(constrainStair({ ...g.stair, x: g.stair.x + p.x - g.from.x, y: g.stair.y + p.y - g.from.y }, plan), g.token)
      return
    }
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
    if (!g.moved && Math.hypot(event.clientX - g.startX, event.clientY - g.startY) < (trace ? 7 : 3)) return
    g.moved = true
    const point = position(event, g.matrix)
    if (g.draw) {
      const to = snapPoint(point, plan, g.walls, g.tolerance, g.from)
      const wall = { x1: g.from.x, y1: g.from.y, x2: to.x, y2: to.y, thickness: 0.012 }
      g.next = wallLength(wall, plan) >= Math.max(1, g.matrix.a * 4) ? [...g.walls, wall] : null
    } else if (g.slot !== null) {
      g.next = g.walls.map((wall, i) => i === g.index ? moveOpening(wall, g.slot, g.from, point, plan) : wall)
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
    if (g.stair) return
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
    if (materials) {
      if (!g.moved) materials.onPick(undefined, g.from.x, g.from.y)
      return
    }
    if (trace) {
      const p = g.from
      if (g.moved || p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) return
      if (trace.length >= 3 && Math.hypot((p.x - trace[0].x) * w, (p.y - trace[0].y) * h) <= 10 * pixel) {
        finishArea()
      } else addPoint(snapPoint(p, plan, walls, g.tolerance))
      return
    }
    if (g.next && g.next !== g.walls) commit(g.next, g.draw ? g.walls.length : g.index, g.draw ? null : g.slot)
    else if (g.index === null && !g.moved) select(null)
  }

  return (
    <div className="plan-board">
      <svg ref={svg} className={draw || placing || trace ? "drawing" : measuring || materials ? "measuring" : ""} aria-label="Editable floor plan"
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
        {materials && <SurfaceDrawing materials={materials} width={w} height={h}/>}
        {showSource && !materials && plan.source && <Blueprint file={plan.source} width={w} height={h}/>}
        {rooms?.map(({ rings }, i) => <path key={i} fillRule="evenodd" pointerEvents="none"
          fill={i % 2 ? "#6fc8be21" : "#79b2ed23"}
          d={rings.map(ring => "M" + ring.map(p => p.x + "," + p.y).join("L") + "Z").join("")}/>)}
        {walls.map(({ x1, x2, y1, y2, thickness, finish }, i) => {
          const dx = (x2 - x1) * w, dy = (y2 - y1) * h
          const length = Math.hypot(dx, dy), weight = thickness * size
          const list = wallOpenings(walls[i])
          return (
            <g key={i} data-wall={i} className={selected === i ? "selected" : ""}
              style={materials && { color: (finish ?? materials.surfaces.walls ?? originalWall).color }}
              transform={`translate(${x1 * w} ${y1 * h}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`}>
              <title>{"Wall " + (i + 1)}</title>
              {materials?.target === "wall:" + i && <line x2={length} stroke="#ff8f49" strokeWidth={weight + 6 * pixel}/>}
              <line x2={length} pathLength="1" strokeDasharray={wallDashes(list)} strokeWidth={weight} stroke="currentColor"/>
              <line x2={length} stroke="transparent" strokeWidth={Math.max(weight, 2.2 * handle)}/>
              {list.map((opening, slot) => {
                const gap = opening.width * length
                const picked = selected === i && slot === activeSlot && !measuring && !materials
                return <g key={slot} data-opening={slot} transform={`translate(${leftEdge(opening) * length} 0)`}
                  color={picked ? "#ff854b" : undefined} stroke="currentColor" fill="none" strokeWidth={Math.min(weight / 4, size / 350)}>
                  <title>{`${opening.kind === "door" ? "Door" : "Window"} ${slot + 1} · Drag along wall`}</title>
                  <line x2={gap} stroke={picked ? "#ff854b40" : "transparent"} strokeWidth={Math.max(weight, 2.2 * handle)}/>
                  <OpeningSymbol opening={opening} gap={gap} weight={weight}/>
                </g>
              })}
            </g>
          )
        })}
        <g pointerEvents={draw || measuring || materials ? "none" : undefined} opacity={measuring || materials ? 0.42 : 1}>
          {items.map((item, index) => <FurnitureSymbol key={index} item={item} index={index}
            selected={furniture.active === index} plan={plan}/>)}
          {placing && hover && <FurnitureSymbol item={placeItem(plan, placing, hover)} plan={plan} preview/>}
        </g>
        {flights.map(f => <g key={f.destination} data-stair={f.up ? "up" : undefined}
          pointerEvents={f.up && !measuring && !materials && !draw && !placing ? "auto" : "none"}
          transform={`translate(${f.x / f.unit} ${f.z / f.unit}) rotate(${f.stair.rotation}) scale(${1 / f.unit})`}>
          <title>{f.up ? "Drag stairs to move" : "Stairs from the floor below"}</title>
          <rect x={-f.run / 2} y={-f.width / 2} width={f.run} height={f.width} fill="#22262d"
            stroke={f.up ? "#ff985c" : "#8fcaff"} strokeWidth="1.5"/>
          {Array.from({ length: f.stair.steps - 1 }, (_, i) => {
            const x = f.run * ((i + 1) / f.stair.steps - 0.5)
            return <line key={i} x1={x} x2={x} y1={-f.width / 2} y2={f.width / 2} stroke="#858b93"/>
          })}
          <path transform={`scale(${f.up ? 1 : -1} 1)`} fill="none" stroke={f.up ? "#ff985c" : "#8fcaff"} strokeWidth="2"
            d={`M${-f.run * 0.38} 0 H${f.run * 0.38} m-7 -5 l7 5 -7 5`}/>
        </g>)}
        {active && !draw && !measuring && [1, 2].map(end => (
          <circle key={end} data-wall={selected} data-end={end} r={handle}
            cx={active["x" + end] * w} cy={active["y" + end] * h} strokeWidth={handle * 0.33}/>
        ))}
        {traced.map((room, i) => <polygon key={i} points={room.rings[0].map(p => p.x + "," + p.y).join(" ")}
          fill="#ff7a3326" stroke="#ffba84" strokeWidth={pixel * 1.5} strokeDasharray={pixel * 5} pointerEvents="none"/>)}
        {trace && <g pointerEvents="none" stroke="#ffa16b" strokeWidth={2 * pixel}>
          <polyline points={trace.map(p => p.x * w + "," + p.y * h).join(" ")} fill="#ff7a333b"/>
          {trace.length >= 3 && <line x1={trace[0].x * w} y1={trace[0].y * h} x2={trace.at(-1).x * w}
            y2={trace.at(-1).y * h} strokeDasharray={pixel * 4}/>}
          {trace.map((p, i) => <circle key={i} cx={p.x * w} cy={p.y * h} r={pixel * (i ? 4 : 6)} fill="#1c2025"/>)}
        </g>}
        {pixel > 0 && !trace && (measuring || (scale && active)) && <MeasurementLabels
          showAll={measuring && lengths && scale} showSelected={!measuring || lengths || !scale}
          {...{ walls, plan, selected, scale, rooms, traced, pixel }}/>}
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
