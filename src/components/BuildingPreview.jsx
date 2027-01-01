import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"
import WebGLGuard from "./WebGLGuard"
import { createBuildingModel } from "./buildingModel"
import { createLandscape } from "./landscapeMeshes"
import { siteSize } from "./landscape"
import { siteInteraction } from "./siteInteraction"

function Model({ plan, levels, gap, roof, roomResults, editor, facade }) {
  const mount = useRef(null), arrange = useRef(null), edit = useRef(null)
  const garden = !!editor
  useEffect(() => {
    const el = mount.current
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x111315)
    const key = new THREE.DirectionalLight(0xfff6e8, 2.25)
    key.position.set(2, 5, 3)
    scene.add(key, new THREE.HemisphereLight(0xfffaff, 0xdad0c6, 1.7))
    const model = createBuildingModel(scene, levels, plan, roomResults)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    const site = garden && createLandscape(scene, plan)
    if (site) {
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      renderer.shadowMap.autoUpdate = false
      key.position.set(-380, 650, 410)
      key.castShadow = true
      key.shadow.mapSize.set(1024, 1024)
      key.shadow.normalBias = 0.45
      key.shadow.bias = -0.0002
      Object.assign(key.shadow.camera, { left: -540, right: 540, top: 540, bottom: -540, near: 1, far: 1800 })
      key.shadow.camera.updateProjectionMatrix()
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(el.clientWidth, el.clientHeight)
    el.appendChild(renderer.domElement)
    const camera = new THREE.PerspectiveCamera(47, 1, 1, 30000)
    camera.position.set(0.55, garden ? 0.78 : roomResults ? 0.44 : 0.62, 1)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false
    controls.minDistance = 40
    controls.maxPolarAngle = Math.PI / 2 - 0.01
    let request = 0, distance = 0, radius
    function draw() {
      if (request) return
      request = requestAnimationFrame(() => {
        request = 0
        renderer.render(scene, camera)
      })
    }
    function fit() {
      const w = el.clientWidth, h = el.clientHeight
      if (!w || !h || !radius) return
      const ratio = distance ? camera.position.length() / distance : 1
      camera.aspect = w / h
      const angle = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect))
      distance = radius / Math.sin(angle)
      camera.position.setLength(distance * ratio)
      camera.updateProjectionMatrix()
      controls.update()
      draw()
    }
    const interaction = site && siteInteraction(renderer.domElement, camera, site, draw, model)
    const perspective = new THREE.Vector3()
    let previous
    edit.current = next => {
      if (!site) return
      if (next.yard !== previous?.yard) {
        site.update(next.yard)
        renderer.shadowMap.needsUpdate = true
      }
      if (next.above !== !!previous?.above) {
        const length = camera.position.length()
        if (next.above) {
          perspective.copy(camera.position)
          camera.position.set(0, 1, 0.0001)
        } else camera.position.copy(perspective)
        camera.position.setLength(length)
        controls.enableRotate = !next.above
        controls.update()
      }
      previous = next
      interaction.update(next)
    }
    arrange.current = (spacing, settings, finish) => {
      radius = model.arrange(spacing, settings, finish)
      if (site) {
        const { width, depth } = siteSize(plan)
        site.root.position.y = model.groundY
        radius = Math.max(radius, Math.hypot(width, depth) * 0.44)
        renderer.shadowMap.needsUpdate = true
      }
      fit()
    }
    controls.addEventListener("change", draw)
    const observer = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight)
      fit()
    })
    observer.observe(el)
    return () => {
      arrange.current = null
      edit.current = null
      if (site) {
        interaction.dispose()
        site.dispose()
        key.shadow.dispose()
      }
      observer.disconnect()
      cancelAnimationFrame(request)
      controls.dispose()
      model.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [plan, levels, roomResults, garden])
  useEffect(() => { arrange.current?.(gap, roof, facade) }, [plan, levels, gap, roof, roomResults, garden, facade])
  useEffect(() => { edit.current?.(editor) }, [plan, levels, roomResults, editor])
  return <div ref={mount} style={{ width: "100%", height: "100%" }}/>
}

export default function BuildingPreview(props) {
  return <WebGLGuard><Model {...props}/></WebGLGuard>
}
