import * as THREE from "three"
import { dimensions } from "./landscape.js"

// Keep pointer feedback in the existing WebGL scene. No React updates,
// building rebuilds or shadow renders while moving a placement outline.
export function siteInteraction(canvas, camera, site, draw, model) {
  const ray = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0))
  const cursor = new THREE.Vector3()
  const marker = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    [-1,-1],[1,-1],[1,1],[-1,1],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z))), new THREE.LineBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }))
  marker.renderOrder = 100
  marker.visible = false
  site.root.add(marker)
  let editor, start
  function aim(e) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera({ x: (e.clientX - rect.left) / rect.width * 2 - 1,
      y: 1 - (e.clientY - rect.top) / rect.height * 2 }, camera)
    ground.constant = -site.root.position.y
    if (!ray.ray.intersectPlane(ground, cursor)) return null
    return { ...editor.placing, x: cursor.x, z: cursor.z }
  }
  function outline(item) {
    marker.visible = !!item
    if (item) {
      const { width, depth } = dimensions(item)
      marker.scale.set(width / 2, 1, depth / 2)
      marker.position.set(item.x, 0.75, item.z)
      marker.material.color.set(editor.placing ? editor.issue(item) ? "#ff5640" : "#8bffb3" : "#ffb045")
    }
    draw()
  }
  function down(e) {
    if (e.button === 0 && e.isPrimary) start = e
    else start = null
  }
  function hover(e) {
    if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 5) start = null
    if (editor?.placing) outline(aim(e))
  }
  function leave() {
    if (editor?.placing) outline(null)
  }
  function up(e) {
    if (!start || start.pointerId !== e.pointerId || !editor) return
    const moved = Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY)
    start = null
    if (moved > 5) return
    const item = aim(e)
    const limit = model?.nearestSurface(ray) ?? Infinity
    if (editor.placing) {
      if (!item || limit < camera.position.distanceTo(cursor) - 0.1) editor.obstructed()
      else editor.place(item)
    } else editor.select(site.pick(ray, limit))
  }
  const events = { pointerdown: down, pointermove: hover, pointerup: up, pointerleave: leave, pointercancel: () => { start = null; leave() } }
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler)
  return {
    update(next) {
      editor = next
      canvas.style.cursor = editor.placing ? "crosshair" : "grab"
      outline(editor.placing ? null : editor.current)
    },
    dispose() {
      for (const [name, handler] of Object.entries(events)) canvas.removeEventListener(name, handler)
      marker.geometry.dispose()
      marker.material.dispose()
      marker.removeFromParent()
    },
  }
}
