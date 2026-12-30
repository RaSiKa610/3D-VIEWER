import { PerspectiveCamera } from "three"
import { OrbitControls } from "three-stdlib"
import { fitDistance } from "./viewerControls.js"
import { currentView, frameOrtho, makeOrtho, sizeOrtho } from "./viewPresets.js"

// Each model is already centered and scaled to a longest side of two.
// Matching the cameras therefore matches the framing, not the physical units.
export function copyView(from, to) {
  to.target.copy(from.target)
  to.object.position.copy(from.object.position)
  if (to.object.zoom !== from.object.zoom) {
    to.object.zoom = from.object.zoom
    to.object.updateProjectionMatrix()
  }
  to.update()
}

export function connectViews(a, b, invalidate) {
  let linked = true
  let copying = false
  function changed({ target }) {
    if (copying) return
    if (linked) {
      copying = true
      try {
        copyView(target, target === a ? b : a)
      } finally {
        copying = false
      }
    }
    invalidate()
  }
  a.addEventListener("change", changed)
  b.addEventListener("change", changed)
  return {
    link(value) {
      linked = value
      if (value) changed({ target: a })
    },
    disconnect() {
      a.removeEventListener("change", changed)
      b.removeEventListener("change", changed)
    },
  }
}

export function fitViews(controls, radius, direction) {
  if (controls[0].object.isOrthographicCamera) {
    for (const control of controls) frameOrtho(control, direction, radius)
    return
  }
  const distance = Math.max(...controls.map(c => fitDistance(c.object, radius)))
  for (const control of controls) {
    control.target.set(0, 0, 0)
    control.object.position.copy(direction).setLength(distance)
    control.update()
  }
}

export function splitViews(elements, canvas, { direction, orthographic }, invalidate) {
  const controls = elements.map(element => {
    const camera = orthographic ? makeOrtho() : new PerspectiveCamera(60, 1, 0.01, 2000)
    camera.position.copy(direction)
    const control = new OrbitControls(camera, element)
    control.minDistance = 0.02
    control.maxDistance = 100
    control.minZoom = 0.01
    control.maxZoom = 1e6
    return control
  })
  const sync = connectViews(controls[0], controls[1], invalidate)
  let radius = 1
  let views
  function reset() {
    fitViews(controls, radius, direction)
    invalidate()
  }
  function resize() {
    const bounds = canvas.getBoundingClientRect()
    views = elements.map((element, i) => {
      const box = element.getBoundingClientRect()
      const { width, height } = box
      const camera = controls[i].object
      if (orthographic) sizeOrtho(camera, width, height)
      else {
        camera.aspect = Math.max(width, 1) / Math.max(height, 1)
        camera.updateProjectionMatrix()
      }
      return { x: box.left - bounds.left, y: bounds.bottom - box.bottom, width, height, camera }
    })
    reset()
  }
  const observer = new ResizeObserver(resize)
  for (const element of [...elements, canvas]) observer.observe(element)
  resize()

  return {
    link: sync.link,
    currentView() {
      const [a, b] = controls.map(currentView)
      return a === b ? a : null
    },
    reset,
    fit(value) {
      radius = value
      reset()
    },
    draw(gl, first, second) {
      if (second) second.environment = first.environment
      drawViews(gl, views, [first, second])
    },
    dispose() {
      observer.disconnect()
      sync.disconnect()
      for (const control of controls) control.dispose()
    },
  }
}

// Share the WebGL context. Clear the whole buffer once, then restrict each
// render to its pane. Restore renderer state for the normal single-model view.
export function drawViews(gl, views, scenes) {
  gl.clear()
  gl.setScissorTest(true)
  try {
    views.forEach(({ x, y, width, height, camera }, i) => {
      if (!scenes[i] || width < 1 || height < 1) return
      gl.setViewport(x, y, width, height)
      gl.setScissor(x, y, width, height)
      gl.render(scenes[i], camera)
    })
  } finally {
    gl.setScissorTest(false)
    gl.setViewport(0, 0, gl.domElement.width / gl.getPixelRatio(), gl.domElement.height / gl.getPixelRatio())
  }
}

export function triangleDifference(a, b) {
  const delta = b.triangleCount - a.triangleCount
  if (!delta) return "Same triangle count"
  const count = Math.abs(delta).toLocaleString()
  return count + (delta > 0 ? " more" : " fewer") + (Math.abs(delta) === 1 ? " triangle" : " triangles") + " than A"
}
