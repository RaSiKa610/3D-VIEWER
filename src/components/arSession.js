import {
  DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  RingGeometry, Scene, WebGLRenderer,
} from "three"
import { arModel } from "./arModel.js"

// Keep the XR renderer independent of the viewer's canvas and orbit camera.
export async function runSession(session, { model, edits, unit, controls, hint, overlay },
  createRenderer = () => new WebGLRenderer({ alpha: true, antialias: true })) {
  const scene = new Scene()
  const camera = new PerspectiveCamera()
  const light = new DirectionalLight(0xffffff, 2.5)
  light.position.set(2, 4, 3)
  const target = new Mesh(new RingGeometry(0.065, 0.08, 48).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xff7139 }))
  target.matrixAutoUpdate = false
  const placement = new Group()
  placement.visible = target.visible = false
  scene.add(light, new HemisphereLight(0xffffff, 0xaaaabb, 1.8), target, placement)

  let renderer, source, ended = false
  const finished = new Promise(resolve => {
    session.addEventListener("end", () => { ended = true; resolve() }, { once: true })
  })
  function place() {
    if (!target.visible) return
    placement.position.setFromMatrixPosition(target.matrix)
    placement.visible = true
    hint("Tap another spot to move")
  }
  function blockSelect(event) {
    if (event.target.closest("button")) event.preventDefault()
  }
  try {
    controls.current = { session, placement }
    overlay.addEventListener("beforexrselect", blockSelect)
    session.addEventListener("select", place)
    renderer = createRenderer()
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType("local")
    await renderer.xr.setSession(session)
    if (ended) return
    const space = await session.requestReferenceSpace("viewer")
    source = await session.requestHitTestSource({ space })
    if (ended) return
    placement.add(arModel(model, edits, unit))
    renderer.setAnimationLoop((_, frame) => {
      if (!frame || ended) return
      const hit = frame.getHitTestResults(source)[0]
      const pose = hit?.getPose(renderer.xr.getReferenceSpace())
      const matrix = pose?.transform.matrix
      // The local Y basis points along the surface normal. Ignore walls.
      const visible = !!matrix && matrix[5] > 0.9
      if (visible !== target.visible) {
        target.visible = visible
        hint(!visible ? "Scan a table or floor" : placement.visible ? "Tap another spot to move" : "Tap to place")
      }
      if (visible) {
        target.matrix.fromArray(matrix)
        target.matrixWorldNeedsUpdate = true
      }
      renderer.render(scene, camera)
    })
    await finished
  } finally {
    if (!ended) await session.end().catch(() => {})
    controls.current = null
    overlay.removeEventListener("beforexrselect", blockSelect)
    session.removeEventListener("select", place)
    source?.cancel()
    renderer?.setAnimationLoop(null)
    scene.traverse(node => {
      node.geometry?.dispose()
      for (const material of [node.material].flat()) material?.dispose()
    })
    renderer?.dispose()
    renderer?.forceContextLoss()
  }
}
