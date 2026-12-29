import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

import { planGeometry } from "./planGeometry"
import WebGLGuard from "./WebGLGuard"

const WALL_HEIGHT = 40 // Relative height. A blueprint alone has no elevation.

function FloorPlanViewer({ walls = [], imageWidth = 1, imageHeight = 1 }) {
  const plan = { walls, imageWidth, imageHeight }
  return (
    <WebGLGuard plan={plan}>
      <FloorPlanScene {...plan} />
    </WebGLGuard>
  )
}

function FloorPlanScene({ walls, imageWidth, imageHeight }) {
  const mountRef = useRef(null)

  useEffect(() => {
    const el = mountRef.current
    if (!el) return

    const plan = planGeometry(walls, imageWidth, imageHeight)
    const centerX = plan.width / 2
    const centerZ = plan.depth / 2
    const width  = el.clientWidth  || window.innerWidth
    const height = el.clientHeight || window.innerHeight

    // ── Scene ─────────────────────────────────────────────────────────────────
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x111111)

    // ── Camera ────────────────────────────────────────────────────────────────
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 5000)
    const fitDistance = () => {
      const radius = Math.hypot(plan.width, plan.depth, WALL_HEIGHT) / 2
      const halfAngle = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(camera.aspect, 1))
      return radius * 1.08 / Math.sin(halfAngle)
    }
    let homeDistance = fitDistance()
    camera.position.set(0.3, 1.2, 0.3).setLength(homeDistance)
    camera.position.add(new THREE.Vector3(centerX, WALL_HEIGHT / 2, centerZ))
    camera.lookAt(centerX, WALL_HEIGHT / 2, centerZ)

    // ── Renderer ──────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    el.appendChild(renderer.domElement)

    // ── Controls ──────────────────────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(centerX, WALL_HEIGHT / 2, centerZ)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.minDistance = 50
    controls.maxDistance = Math.max(2000, homeDistance * 1.5)
    camera.far = controls.maxDistance + 1000
    camera.updateProjectionMatrix()
    controls.update()

    // ── Lighting ──────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambient)

    const sun = new THREE.DirectionalLight(0xffffff, 1.2)
    sun.position.set(400, 600, 300)
    sun.castShadow = true
    scene.add(sun)

    const fillLight = new THREE.PointLight(0x7c3aed, 0.6, 1200)
    fillLight.position.set(centerX, 200, centerZ)
    scene.add(fillLight)

    // ── Grid / Floor ──────────────────────────────────────────────────────────
    const gridHelper = new THREE.GridHelper(750, 30, 0x333333, 0x222222)
    gridHelper.position.set(centerX, 0, centerZ)
    scene.add(gridHelper)

    const floorGeo = new THREE.PlaneGeometry(plan.width, plan.depth)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a2e,
      roughness: 0.9,
      metalness: 0.1,
    })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(centerX, -0.5, centerZ)
    floor.receiveShadow = true
    scene.add(floor)

    // ── Wall material ─────────────────────────────────────────────────────────
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      roughness: 0.45,
      metalness: 0.3,
      emissive: 0x2a0a5e,
      emissiveIntensity: 0.3,
    })

    // ── Build wall meshes ─────────────────────────────────────────────────────
    const wallGeo = new THREE.BoxGeometry(1, 1, 1)
    const meshes = new THREE.InstancedMesh(wallGeo, wallMat, plan.boxes.length)
    const transform = new THREE.Object3D()
    plan.boxes.forEach(({ x, z, length, angle, thickness }, index) => {
      transform.position.set(x, WALL_HEIGHT / 2, z)
      transform.rotation.y = angle
      transform.scale.set(length, WALL_HEIGHT, thickness)
      transform.updateMatrix()
      meshes.setMatrixAt(index, transform.matrix)
    })
    meshes.castShadow = true
    meshes.receiveShadow = true
    scene.add(meshes)

    // ── Handle window resize ──────────────────────────────────────────────────
    const onResize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      const zoomRatio = camera.position.distanceTo(controls.target) / homeDistance
      camera.aspect = w / h
      homeDistance = fitDistance()
      controls.maxDistance = Math.max(2000, homeDistance * 1.5)
      camera.far = controls.maxDistance + 1000
      camera.position.sub(controls.target).setLength(homeDistance * zoomRatio).add(controls.target)
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const resize = new ResizeObserver(onResize)
    resize.observe(el)

    // ── Render loop ───────────────────────────────────────────────────────────
    let animId
    const animate = () => {
      animId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // ── Cleanup ───────────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(animId)
      resize.disconnect()
      controls.dispose()
      meshes.dispose()
      wallGeo.dispose()
      wallMat.dispose()
      gridHelper.dispose()
      floorGeo.dispose()
      floorMat.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      if (el.contains(renderer.domElement)) {
        el.removeChild(renderer.domElement)
      }
    }
  }, [walls, imageWidth, imageHeight])

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "100%", background: "#111" }}
    />
  )
}

export default FloorPlanViewer
