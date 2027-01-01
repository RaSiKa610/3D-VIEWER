import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"
import WebGLGuard from "./WebGLGuard"
import { createBuildingModel } from "./buildingModel"

function Model({ plan, levels, gap, roof, roomResults }) {
  const mount = useRef(null), arrange = useRef(null)
  useEffect(() => {
    const el = mount.current
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x111315)
    const key = new THREE.DirectionalLight(0xfff6e8, 2.25)
    key.position.set(2, 5, 3)
    scene.add(key, new THREE.HemisphereLight(0xfffaff, 0xdad0c6, 1.7))
    const model = createBuildingModel(scene, levels, plan, roomResults)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(el.clientWidth, el.clientHeight)
    el.appendChild(renderer.domElement)
    const camera = new THREE.PerspectiveCamera(47, 1, 1, 30000)
    camera.position.set(0.55, roomResults ? 0.44 : 0.62, 1)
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
    arrange.current = (spacing, settings) => { radius = model.arrange(spacing, settings); fit() }
    controls.addEventListener("change", draw)
    const observer = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight)
      fit()
    })
    observer.observe(el)
    return () => {
      arrange.current = null
      observer.disconnect()
      cancelAnimationFrame(request)
      controls.dispose()
      model.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [plan, levels, roomResults])
  useEffect(() => { arrange.current?.(gap, roof) }, [plan, levels, gap, roof, roomResults])
  return <div ref={mount} style={{ width: "100%", height: "100%" }}/>
}

export default function BuildingPreview(props) {
  return <WebGLGuard><Model {...props}/></WebGLGuard>
}
