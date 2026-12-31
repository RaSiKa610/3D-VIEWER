import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

import { planGeometry } from "./planGeometry"
import { angleOf, catalog, furnitureBoxes } from "./furniture"
import { createFurnitureMeshes } from "./furnitureMeshes"
import WebGLGuard from "./WebGLGuard"

const WALL_HEIGHT = 40 // Relative height. A blueprint alone has no elevation.

function FloorPlanViewer({ walls = [], imageWidth = 1, imageHeight = 1, selected, onSelect,
  furniture = [], activeItem, onItem, inspecting }) {
  const plan = { walls, imageWidth, imageHeight, furniture }
  return (
    <WebGLGuard plan={plan}>
      <FloorPlanScene {...plan} selected={selected} onSelect={onSelect} activeItem={activeItem}
        onItem={onItem} inspecting={inspecting}/>
    </WebGLGuard>
  )
}

function FloorPlanScene({ walls, imageWidth, imageHeight, selected, onSelect, furniture, activeItem, onItem, inspecting }) {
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
    const planRadius = Math.hypot(plan.width, plan.depth, WALL_HEIGHT) / 2
    let radius = planRadius
    const fitDistance = () => {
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
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    el.appendChild(renderer.domElement)

    // ── Controls ──────────────────────────────────────────────────────────────
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(centerX, WALL_HEIGHT / 2, centerZ)
    controls.minDistance = 50
    controls.maxDistance = Math.max(2000, homeDistance * 1.5)
    camera.far = controls.maxDistance + 1000
    camera.updateProjectionMatrix()
    controls.update()
    controls.saveState()

    // ── Lighting ──────────────────────────────────────────────────────────────
    const ambient = new THREE.HemisphereLight(0xfff9f1, 0xe3d6cb, 1.35)
    scene.add(ambient)

    const sun = new THREE.DirectionalLight(0xfff6e9, 2.05)
    sun.target.position.set(centerX, 0, centerZ)
    sun.position.set(centerX + 290, 530, centerZ + 230)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.bias = -0.00015
    sun.shadow.radius = 2
    scene.add(sun, sun.target)

    const fillLight = new THREE.DirectionalLight(0xe6efff, 0.65)
    fillLight.position.set(-2, 1, -1)
    scene.add(fillLight)

    // ── Grid / Floor ──────────────────────────────────────────────────────────
    const gridHelper = new THREE.GridHelper(750, 30, 0x333333, 0x222222)
    gridHelper.position.set(centerX, -0.2, centerZ)
    scene.add(gridHelper)

    const floorGeo = new THREE.PlaneGeometry(plan.width, plan.depth)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x45464a,
      roughness: 0.9,
      metalness: 0.1,
    })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(centerX, -0.04, centerZ)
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
    const furnishings = createFurnitureMeshes(scene)
    let pickups = [], inspectingIndex = null, inspectedScale
    let meshes, boxes, select, pickItem, start
    const transform = new THREE.Object3D()
    let pending = 0
    function draw() {
      if (pending) return
      pending = requestAnimationFrame(() => {
        pending = 0
        if (scene.fog) {
          const distance = camera.position.distanceTo(controls.target)
          scene.fog.near = distance + radius
          scene.fog.far = distance + radius * 5
        }
        renderer.render(scene, camera)
      })
    }
    controls.addEventListener("change", draw)
    // Close-ups reuse this canvas and preserve the plan camera and layout.
    function frame(index, piece) {
      controls.maxPolarAngle = index === null ? Math.PI : Math.PI / 2 - 0.02
      controls.enablePan = index === null
      if (index !== null) {
        if (inspectingIndex === null) controls.saveState()
        const design = catalog[piece.kind]
        const scale = piece.scale / 200
        const ratio = scale / (inspectedScale || scale)
        inspectedScale = scale
        radius = Math.hypot(design.width, design.depth, design.height) * scale / 2
        controls.minDistance = radius * 0.35
        if (index === inspectingIndex) {
          camera.position.sub(controls.target).multiplyScalar(ratio)
        } else {
          camera.position.set(0.6, 0.52, 1).applyAxisAngle(camera.up, -angleOf(piece)).setLength(fitDistance())
        }
        controls.target.set(centerX, design.height * scale / 2, centerZ)
        camera.position.add(controls.target)
        scene.background.set(0x27282b)
        scene.fog ??= new THREE.Fog(scene.background)
        floor.scale.set(5000 / plan.width, 5000 / plan.depth, 1)
      } else {
        radius = planRadius
        controls.minDistance = 50
        controls.reset()
        scene.background.set(0x111111)
        scene.fog = null
        floor.scale.setScalar(1)
      }
      inspectingIndex = index
      homeDistance = fitDistance()
      gridHelper.visible = index === null
      controls.update()
      const extent = radius * 1.2
      Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent,
        near: 1, far: 1200 })
      sun.shadow.normalBias = extent / 1300
      sun.shadow.camera.updateProjectionMatrix()
    }

    update.current = (items, active, choose, pieces, activePiece, choosePiece, inspect) => {
      const focus = inspect ? pieces[activePiece] : null
      const index = focus ? activePiece : null
      if (!meshes || inspectingIndex !== index || (focus && focus.scale / 200 !== inspectedScale)) frame(index, focus)
      const parts = focus
        ? furnitureBoxes([{ ...focus, x: centerX / 500, y: centerZ / 500 }], { imageWidth: 1000, imageHeight: 1000 })
        : furnitureBoxes(pieces, { imageWidth, imageHeight })
      pickups = furnishings.update(parts, focus ? null : activePiece)
      boxes = focus ? [] : planGeometry(items, imageWidth, imageHeight).boxes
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
        meshes.setColorAt(i, box.index === active ? accent : normal)
      })
      meshes.instanceMatrix.needsUpdate = true
      if (meshes.instanceColor) meshes.instanceColor.needsUpdate = true
      meshes.boundingSphere = null
      renderer.shadowMap.needsUpdate = true
      draw()
    }
    const canvas = renderer.domElement
    const down = event => { start = event }
    function pick(event) {
      if (inspectingIndex !== null || !start || start.button !== 0 || start.pointerId !== event.pointerId ||
          Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) > 4) return
      const rect = canvas.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera({ x: (event.clientX - rect.left) / rect.width * 2 - 1,
        y: 1 - (event.clientY - rect.top) / rect.height * 2 }, camera)
      const [hit] = ray.intersectObjects([meshes, ...pickups], false)
      if (hit && hit.object !== meshes) pickItem?.(hit.object.userData.indices[hit.instanceId])
      else select?.(hit ? boxes[hit.instanceId].index : null)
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
      furnishings.dispose()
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
    update.current?.(walls, selected, onSelect, furniture, activeItem, onItem, inspecting)
  }, [walls, selected, onSelect, furniture, activeItem, onItem, inspecting, imageWidth, imageHeight])

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "100%", background: "#111" }}
    />
  )
}

export default FloorPlanViewer
