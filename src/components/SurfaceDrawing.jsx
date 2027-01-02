import { useEffect, useId, useRef } from "react"
import { finishStyle, originalFloor } from "./planFinishes"
import { floorPixels } from "./floorTiles"
import { tileSize } from "./planTextures"

const previews = new WeakMap()

function Pattern({ id, finish, scale }) {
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
  const side = finishStyle(finish).repeat * finish.size / 100 * scale
  const aspect = tile?.aspect ?? 1
  const width = side * Math.min(1, aspect), height = side / Math.max(1, aspect)
  return <pattern id={id} patternUnits="userSpaceOnUse" width={width} height={height}
    patternTransform={`rotate(${rotation})`}>
    <rect width={width} height={height} fill={finish.color}/>
    <image ref={image} width={width} height={height} preserveAspectRatio="none" style={{ mixBlendMode:"multiply" }}/>
  </pattern>
}

const fill = (id, finish) => finish.kind === "solid" ? finish.color : `url(#${id}) ${finish.color}`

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
