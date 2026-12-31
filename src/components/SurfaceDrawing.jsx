import { originalFloor } from "./planFinishes"

export default function SurfaceDrawing({ materials, width, height }) {
  const { surfaces, rooms, byRoom, target, enclosed } = materials
  return <g pointerEvents="none" stroke="none">
    {!enclosed && <rect width={width} height={height} fill={(surfaces.floor ?? originalFloor).color}/>}
    {rooms.map(({ rings }, i) => (
      <path key={i} fillRule="evenodd" fill={byRoom.get(i)?.color ?? (enclosed ? surfaces.floor.color : "none")}
        stroke={target === "room:" + i ? "#ff8f49" : "none"} strokeWidth={Math.max(width, height) * 0.025}
        d={rings.map(ring => "M" + ring.map(p => p.x + "," + p.y).join("L") + "Z").join("")}/>
    ))}
  </g>
}
