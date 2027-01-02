import { useEffect, useId, useRef } from "react"
import { repeatSize, originalFloor } from "./planFinishes"
import { wallOpenings, leftEdge, rightEdge } from "./wallOpenings"
import { openingOptions } from "./openingOptions"
import { floorPixels } from "./floorTiles"
import { tileSize } from "./planTextures"

const previews = new WeakMap()

function Pattern({ id, finish, scale, wall = false }) {
  const image = useRef(null)
  const { kind, tile, rotation = 0 } = finish
  useEffect(() => {
    if (kind === "solid") return
    const pixels = floorPixels(kind, tile)
    if (!previews.has(pixels)) {
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = tileSize
      const context = canvas.getContext("2d")
      const data = context.createImageData(tileSize, tileSize)
      data.data.set(pixels)
      context.putImageData(data, 0, 0)
      previews.set(pixels, canvas.toDataURL())
    }
    image.current.setAttribute("href", previews.get(pixels))
  }, [kind, tile])
  if (kind === "solid") return null
  const side = repeatSize(finish, wall) * scale
  const aspect = tile?.aspect ?? 1
  const width = side * Math.min(1, aspect), height = side / Math.max(1, aspect)
  return <pattern id={id} patternUnits="userSpaceOnUse" width={width} height={height}
    patternTransform={`rotate(${rotation})`}>
    <rect width={width} height={height} fill={finish.color}/>
    <image ref={image} width={width} height={height} preserveAspectRatio="none" style={{ mixBlendMode:"multiply" }}/>
  </pattern>
}

const fill = (id, finish) => finish.kind === "solid" ? finish.color : `url(#${id}) ${finish.color}`

export function WallPreview({ finish, wall, plan, side }) {
  const id = useId().replace(/\W/g, "")
  const { imageWidth, imageHeight } = plan
  const unit = 500 / Math.max(imageWidth,imageHeight)
  const width = wall ? Math.hypot((wall.x2-wall.x1)*imageWidth, (wall.y2-wall.y1)*imageHeight)*unit : 108
  const height = (wall?.height ?? 0.08)*500
  if (!width) return null
  const holes = wallOpenings(wall).map(opening => {
    const { top, sill = 0 } = openingOptions(opening)
    const start = side === "sideB" ? 1-rightEdge(opening) : leftEdge(opening)
    return `M${start*width} ${(100-top)*height/100}h${opening.width*width}v${(top-sill)*height/100}h${-opening.width*width}Z`
  })
  return <svg className="wall-preview" role="img" aria-label="Wall finish preview"
    viewBox={`0 0 ${width} ${height}`}>
    <defs><Pattern id={id} finish={finish} scale={1} wall/></defs>
    <path fill={fill(id,finish)} fillRule="evenodd" d={`M0 0H${width}V${height}H0Z` + holes.join("")}/>
  </svg>
}

export default function SurfaceDrawing({ materials, width, height }) {
  const { surfaces, rooms, byRoom, target, enclosed } = materials
  const id = useId().replace(/\W/g, "")
  const floor = surfaces.floor ?? originalFloor
  const scale = Math.max(width, height) / 500
  return <g pointerEvents="none" stroke="none">
    <defs>
      <Pattern id={id} finish={floor} scale={scale}/>
      {Array.from(byRoom, ([i, finish]) => <Pattern key={i} id={id + "-" + i} finish={finish} scale={scale}/>)}
    </defs>
    {!enclosed && <rect width={width} height={height} fill={fill(id, floor)}/>}
    {rooms.map(({ rings }, i) => (
      <path key={i} fillRule="evenodd" fill={byRoom.has(i) ? fill(id + "-" + i, byRoom.get(i)) : enclosed ? fill(id, floor) : "none"}
        stroke={target === "room:" + i ? "#ff8f49" : "none"} strokeWidth={Math.max(width, height) * 0.025}
        d={rings.map(ring => "M" + ring.map(p => p.x + "," + p.y).join("L") + "Z").join("")}/>
    ))}
  </g>
}
