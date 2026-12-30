import { useLayoutEffect, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { Vector3 } from "three"
import { labelRect, projectAnchor } from "./annotations"

const font = "600 13px Arial, sans-serif"
const height = 30

function caption(ctx, title, maxWidth) {
  if (ctx.measureText(title).width <= maxWidth) return title
  const letters = Array.from(title)
  while (letters.length && ctx.measureText(letters.join("") + "…").width > maxWidth) letters.pop()
  return letters.join("") + "…"
}

function paint(canvas, pins, view, ratio) {
  const w = Math.round(view.width * ratio), h = Math.round(view.height * ratio)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext("2d")
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, view.width, view.height)
  ctx.font = font
  ctx.textBaseline = "middle"
  const boxes = []
  for (const pin of pins) {
    const { x, y, label, button } = pin
    if (button) button.hidden = !pin.visible
    if (!pin.visible) continue
    pin.text = caption(ctx, label.title, Math.min(180, view.width * 0.44))
    const width = Math.ceil(ctx.measureText(pin.text).width) + 42
    const box = labelRect(x, y, width, height, view, boxes)
    boxes.push(box)
    pin.box = box
    if (button) Object.assign(button.style, {
      left: box.left + "px", top: box.top + "px", width: width + "px", height: height + "px",
    })
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(box.left + width / 2, box.top + height / 2)
    ctx.strokeStyle = label.color
    ctx.lineWidth = 1.7
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, 5, 0, 2 * Math.PI)
    ctx.fillStyle = "#141517"
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.stroke()
  }
  for (const { visible, label, text, box, number } of pins) {
    if (!visible) continue
    const { left, top, width } = box
    const middle = top + height / 2
    ctx.beginPath()
    ctx.roundRect(left, top, width, height, 8)
    ctx.fillStyle = "#161719f7"
    ctx.fill()
    ctx.strokeStyle = label.color
    ctx.lineWidth = 1.3
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(left + 15, middle, 10, 0, 2 * Math.PI)
    ctx.fillStyle = label.color
    ctx.fill()
    ctx.fillStyle = "#111214"
    ctx.textAlign = "center"
    ctx.fillText(String(number), left + 15, middle + 0.5, 16)
    ctx.textAlign = "left"
    ctx.fillStyle = "white"
    ctx.fillText(text, left + 31, middle + 0.5)
  }
}

function renderPins(state, { camera, size, viewport }, plane) {
  if (!state || !size.width || !size.height) return
  const ratio = Math.min(viewport.dpr, 2)
  let changed = state.size !== size || state.ratio !== ratio
  camera.updateMatrixWorld()
  for (const pin of state.pins) {
    const visible = projectAnchor(pin.label.anchor, camera, plane, pin.point)
    const x = Math.round((pin.point.x + 1) * size.width / 2)
    const y = Math.round((1 - pin.point.y) * size.height / 2)
    if (pin.visible !== visible || (visible && (x !== pin.x || y !== pin.y))) changed = true
    pin.visible = visible
    pin.x = x
    pin.y = y
  }
  if (changed) {
    paint(state.canvas, state.pins, size, ratio)
    state.size = size
    state.ratio = ratio
  }
}

// One screen-space canvas keeps text crisp at any zoom. The transparent
// buttons above each label provide mouse, touch and keyboard access.
export default function AnnotationLayer({ labels, overlay, plane }) {
  const frame = useRef(null)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    const element = overlay.current
    if (!element) return
    const buttons = element.querySelectorAll("button")
    const pins = labels.map((label, index) => ({
      label, number: index + 1, button: buttons[index], point: new Vector3(),
    }))
    frame.current = { pins, canvas: element.querySelector("canvas") }
    invalidate()
  }, [labels, overlay, invalidate])

  useFrame(state => renderPins(frame.current, state, plane))
  return null
}
