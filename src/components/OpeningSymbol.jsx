import { doorSwing, openingOptions } from "./openingOptions"

export default function OpeningSymbol({ opening, gap, weight }) {
  const options = openingOptions(opening)
  if (opening.kind === "window") {
    if (options.style === "sliding") {
      const offset = gap / 2 * options.slide / 100
      return <>
        <rect x={offset} y={-weight / 3} width={gap / 2} height={weight / 4}/>
        <rect x={gap / 2} y={weight / 12} width={gap / 2} height={weight / 4}/>
      </>
    }
    return <>
      <rect x="0" y={-weight / 4} width={gap} height={weight / 2}/>
      {options.style === "grid" && <line x1={gap / 2} x2={gap / 2} y1={-weight / 3} y2={weight / 3}/>}
    </>
  }
  const { side, direction } = doorSwing(options)
  return <g transform={`translate(${direction < 0 ? gap : 0} 0) scale(${direction} ${side})`}>
    <path d={`M${gap} 0 A${gap} ${gap} 0 0 1 0 ${gap}`} strokeDasharray={gap / 17} pointerEvents="none"/>
    <line x2={gap} transform={`rotate(${options.angle})`} strokeWidth={Math.min(weight * 0.45, gap * 0.07)}/>
    <circle r={Math.min(weight * 0.32, gap * 0.06)} fill="currentColor"/>
  </g>
}
