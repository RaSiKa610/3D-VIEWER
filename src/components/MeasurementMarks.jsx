import { useEffect, useMemo } from "react"
import { useThree } from "@react-three/fiber"
import { Line } from "@react-three/drei"
import { CanvasTexture, SRGBColorSpace } from "three"

// Small camera-facing textures stay legible as the model turns. They render
// into the existing WebGL canvas, so screenshots include the measurement.
function makeBadge(text) {
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")
  const font = "bold 13px Arial, sans-serif"
  ctx.font = font
  const width = text ? Math.ceil(ctx.measureText(text).width) + 20 : 16
  const height = text ? 26 : 16
  canvas.width = width * 2
  canvas.height = height * 2
  ctx.scale(2, 2)
  ctx.fillStyle = "#141517"
  ctx.strokeStyle = "#ff874e"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(1, 1, width - 2, height - 2, 7)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = "white"
  if (text) {
    ctx.font = font
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(text, width / 2, height / 2 + 1)
  } else {
    ctx.beginPath()
    ctx.arc(8, 8, 3, 0, 2 * Math.PI)
    ctx.fill()
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return { texture, width, height }
}

function Badge({ point, text }) {
  const { texture, width, height } = useMemo(() => makeBadge(text), [text])
  useEffect(() => () => texture.dispose(), [texture])
  const pixel = useThree(state => 2 / (state.size.height * state.camera.projectionMatrix.elements[5]))
  return (
    <sprite position={point} center={text ? [0.5, -0.55] : [0.5, 0.5]}
      scale={[width * pixel, height * pixel, 1]} renderOrder={1002}>
      <spriteMaterial map={texture} sizeAttenuation={false} toneMapped={false}
        transparent depthTest={false} depthWrite={false}/>
    </sprite>
  )
}

export default function MeasurementMarks({ points, label }) {
  const [a, b, c] = points
  if (!a) return null
  return (
    <>
      {b && <Line points={points} color="#ff793d" lineWidth={2.5} renderOrder={1001}
        transparent depthTest={false} depthWrite={false} toneMapped={false}/>}
      {points.map((point, index) => <Badge key={index} point={point}/>)}
      {label && <Badge point={c ? b : a.clone().lerp(b, 0.5)} text={label}/>}
    </>
  )
}
