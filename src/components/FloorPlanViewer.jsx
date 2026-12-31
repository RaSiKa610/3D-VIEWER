import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

import { planGeometry } from "./planGeometry"
import { furnitureBoxes } from "./furniture"
import WebGLGuard from "./WebGLGuard"

const WALL_HEIGHT = 40 // Relative height. A blueprint alone has no elevation.

function FloorPlanViewer({ walls = [], imageWidth = 1, imageHeight = 1, selected, onSelect,
  furniture = [], activeItem, onItem }) {
  const plan = { walls, imageWidth, imageHeight, furniture }
  return (
    <WebGLGuard plan={plan}>
      <FloorPlanScene {...plan} selected={selected} onSelect={onSelect} activeItem={activeItem} onItem={onItem}/>
    </WebGLGuard>
  )
}

function FloorPlanScene({ walls, imageWidth, imageHeight, selected, onSelect, furniture, activeItem, onItem }) {
  const mountRef = useRef(null)
  const update = useRef(null)

  useEffect(() => {
    const el = mountRef.current
    if (!el) return

    const plan = planGeometry([], imageWidth, imageHeight)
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
    camera.position.set(0.55, 1, 0.85).setLength(homeDistance)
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
    controls.minDistance = 50
    controls.maxDistance = Math.max(2000, homeDistance * 1.5)
    camera.far = controls.maxDistance + 1000
    camera.updateProjectionMatrix()
    controls.update()

    // ── Lighting ──────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xffffff, 0.85)
    scene.add(ambient)

    const sun = new THREE.DirectionalLight(0xffffff, 2.2)
    sun.position.set(400, 600, 300)
    sun.castShadow = true
    scene.add(sun)

    const fillLight = new THREE.DirectionalLight(0xffe1cd, 0.5)
    fillLight.position.set(-2, 1, -1)
    scene.add(fillLight)

    // ── Grid / Floor ──────────────────────────────────────────────────────────
    const gridHelper = new THREE.GridHelper(750, 30, 0x333333, 0x222222)
    gridHelper.position.set(centerX, 0, centerZ)
    scene.add(gridHelper)

    const floorGeo = new THREE.PlaneGeometry(plan.width, plan.depth)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x303337,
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
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.05,
    })

    // ── Build wall meshes ─────────────────────────────────────────────────────
    const wallGeo = new THREE.BoxGeometry(1, 1, 1)
    const normal = new THREE.Color(0xff7942)
    const accent = new THREE.Color(0x52cfec)
    const finish = new THREE.Color()
    let meshes, boxes, select, pickItem, start
    const transform = new THREE.Object3D()
    let pending = 0
    function draw() {
      if (pending) return
      pending = requestAnimationFrame(() => {
        pending = 0
        renderer.render(scene, camera)
      })
    }
    controls.addEventListener("change", draw)
    update.current = (items, active, choose, pieces, activePiece, choosePiece) => {
      boxes = planGeometry(items, imageWidth, imageHeight).boxes
      boxes.push(...furnitureBoxes(pieces, { imageWidth, imageHeight }))
      select = choose
      pickItem = choosePiece
      if (!meshes || boxes.length > meshes.instanceMatrix.count) {
        if (meshes) {
          scene.remove(meshes)
          meshes.dispose()
        }
        meshes = new THREE.InstancedMesh(wallGeo, wallMat, Math.max(32, boxes.length * 2))
        meshes.castShadow = true
        meshes.receiveShadow = true
        scene.add(meshes)
      }
      meshes.count = boxes.length
      boxes.forEach((box, i) => {
        transform.position.set(box.x, box.y, box.z)
        transform.rotation.y = box.angle
        transform.scale.set(box.length, box.height, box.thickness)
        transform.updateMatrix()
        meshes.setMatrixAt(i, transform.matrix)
        if (box.itemIndex !== undefined) {
          finish.set(box.color)
          if (box.itemIndex === activePiece) finish.lerp(accent, 0.35)
          meshes.setColorAt(i, finish)
        } else meshes.setColorAt(i, box.index === active ? accent : normal)
      })
      meshes.instanceMatrix.needsUpdate = true
      if (meshes.instanceColor) meshes.instanceColor.needsUpdate = true
      meshes.boundingSphere = null
      draw()
    }
    const canvas = renderer.domElement
    const down = event => { start = event }
    function pick(event) {
      if (!start || start.button !== 0 || start.pointerId !== event.pointerId ||
          Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) > 4) return
      const rect = canvas.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera({ x: (event.clientX - rect.left) / rect.width * 2 - 1,
        y: 1 - (event.clientY - rect.top) / rect.height * 2 }, camera)
      const [hit] = ray.intersectObject(meshes, false)
      const box = hit && boxes[hit.instanceId]
      if (box?.itemIndex !== undefined) pickItem?.(box.itemIndex)
      else select?.(box?.index ?? null)
    }
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointerup", pick)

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
      draw()
    }
    const resize = new ResizeObserver(onResize)
    resize.observe(el)

    // ── Cleanup ───────────────────────────────────────────────────────────────
    return () => {
      update.current = null
      cancelAnimationFrame(pending)
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointerup", pick)
      controls.removeEventListener("change", draw)
      resize.disconnect()
      controls.dispose()
      meshes?.dispose()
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
  }, [imageWidth, imageHeight])

  useEffect(() => {
    update.current?.(walls, selected, onSelect, furniture, activeItem, onItem)
  }, [walls, selected, onSelect, furniture, activeItem, onItem, imageWidth, imageHeight])

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "100%", background: "#111" }}
    />
  )
}

export default FloorPlanViewer
