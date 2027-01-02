import { lazy, Suspense, useEffect, useMemo, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

import { planGeometry, openingPreview, typicalWallHeight } from "./planGeometry"
import { defaultLighting } from "./floorLighting"
import { createPlanLights } from "./planLights"
import LightPlacement from "./LightPlacementOverlay.jsx"
import { frameCeiling } from "./lightPlacement"
import { createOpeningMeshes } from "./openingMeshes"
import { angleOf, itemDimensions, furnitureBoxes } from "./furniture"
import { createFurnitureMeshes } from "./furnitureMeshes"
import { plainPlan } from "./planFinishes"
import { createPlanSurfaces, pickedWallSide } from "./planSurfaceMeshes"
import { createStairMesh, disposeStairs } from "./stairMeshes"
import { levelRise } from "./stairs"
import { createCeiling, disposeCover, floorCover } from "./coverMeshes"
import { createLandscape } from "./landscapeMeshes"
import WebGLGuard from "./WebGLGuard"
import { RoomTags } from "./RoomLabels.jsx"
import { positionRoomTags } from "./roomLabels"

const WALL_HEIGHT = 40 // Relative height. A blueprint alone has no elevation.
const defaultMaterials = { surfaces: plainPlan, rooms: [], byRoom: new Map() }
const Walkthrough = lazy(() => import("./Walkthrough"))
const GuidedTour = lazy(() => import("./GuidedTour.jsx"))

function FloorPlanViewer({ walls = [], imageWidth = 1, imageHeight = 1, selected, onSelect, activeSlot, tags, walkLabels, tour, capture,
  furniture = [], activeItem, onItem, inspecting, materials = defaultMaterials, walking, scale, walkDemo, ceilingFinish,
  lighting = defaultLighting, selectedLight, onLightPick, placement, finishPlacement, flights, levels, travel, arrival, walkSite }) {
  const bridge = useRef(null)
  const plan = { walls, imageWidth, imageHeight, furniture, materials }
  return (
    <WebGLGuard plan={plan}>
      <FloorPlanScene {...plan} capture={capture} tags={tags} selected={selected} activeSlot={activeSlot} onSelect={onSelect} activeItem={activeItem}
        onItem={onItem} inspecting={inspecting} bridge={bridge} walking={walking} ceilingFinish={ceilingFinish}
        lighting={lighting} selectedLight={selectedLight} onLightPick={onLightPick}
        placement={placement} finishPlacement={finishPlacement} flights={flights} walkSite={walkSite}/>
      {walking && <Suspense fallback={null}>
        {tour ? <GuidedTour {...tour} {...{ imageWidth, imageHeight, levels, flights, ceilingFinish, scale, bridge, travel }}/>
        : <Walkthrough {...plan} rooms={materials.rooms} labels={walkLabels} scale={scale} bridge={bridge} demo={walkDemo}
          flights={flights} levels={levels} ceilingFinish={ceilingFinish} travel={travel} arrival={arrival}/>}
      </Suspense>}
    </WebGLGuard>
  )
}

function FloorPlanScene({ walls, imageWidth, imageHeight, selected, onSelect, furniture, activeItem, onItem, inspecting, ceilingFinish, capture,
  materials: styles, tags, bridge, walking, activeSlot, lighting, selectedLight, onLightPick, placement, finishPlacement, flights, walkSite }) {
  const mountRef = useRef(null)
  const tagHost = useRef(null), projectTags = useRef(null)
  const update = useRef(null)
  const illuminate = useRef(null)
  const landscape = useRef(null)
  const ceiling = useMemo(() => typicalWallHeight(walls), [walls])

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
    const camera = new THREE.PerspectiveCamera(60, width / height, 1, 5000)
    const topCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500)
    frameCeiling(topCamera, width, height, plan)
    let placing = false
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
    const lights = createPlanLights(scene, plan)
    landscape.current = ({ yard, elevation }) => {
      const site = createLandscape(scene, { imageWidth, imageHeight })
      site.root.position.set(centerX, -elevation, centerZ)
      site.update(yard)
      lights.invalidateShadows()
      renderer.shadowMap.needsUpdate = true
      draw()
      return site
    }
    const { sun } = lights
    let pickLight
    illuminate.current = (settings, height, selected, walk, inspect, choose, mode) => {
      placing = !!mode
      pickLight = choose
      if (lights.update(settings, height, selected, walk, inspect)) renderer.shadowMap.needsUpdate = true
      draw()
    }

    // ── Grid / Floor ──────────────────────────────────────────────────────────
    const gridHelper = new THREE.GridHelper(750, 30, 0x333333, 0x222222)
    gridHelper.position.set(centerX, -1, centerZ)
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

    const materials = createPlanSurfaces(scene, floor, plan, 500 / Math.max(imageWidth, imageHeight))
    const furnishings = createFurnitureMeshes(scene)
    const fixtures = createOpeningMeshes(scene)
    let stairs, previousFlights, lid, stairViews
    let pickups = [], inspectingIndex = null
    let meshes, select, pickItem, pickSurface, start
    let pending = 0
    const tagPoint = new THREE.Vector3()
    const unit = 500 / Math.max(imageWidth, imageHeight)
    let tagHeight = WALL_HEIGHT
    function placeTags() {
      if (!tagHost.current) return
      const w = el.clientWidth, h = el.clientHeight
      positionRoomTags(tagHost.current, (x, y) => {
        tagPoint.set(x * unit, tagHeight, y * unit).project(camera)
        if (tagPoint.z < -1 || tagPoint.z > 1) return null
        return { x: (1 + tagPoint.x) * w / 2, y: (1 - tagPoint.y) * h / 2 }
      })
    }
    projectTags.current = height => {
      tagHeight = height * 0.85
      draw()
    }
    function draw() {
      if (pending) return
      pending = requestAnimationFrame(() => {
        pending = 0
        if (scene.fog) {
          const distance = camera.position.distanceTo(controls.target)
          scene.fog.near = distance + radius
          scene.fog.far = distance + radius * 5
        }
        stairViews?.update(camera)
        renderer.render(scene, placing ? topCamera : camera)
        if (feed.ready) feed.recording?.present()
        placeTags()
      })
    }
    controls.addEventListener("change", draw)
    // Close-ups reuse this canvas and preserve the plan camera and layout.
    function frame(index, piece, section, nextRadius) {
      controls.maxPolarAngle = index === null ? Math.PI : Math.PI / 2 - 0.02
      controls.enablePan = index === null
      if (index !== null) {
        if (inspectingIndex === null) controls.saveState()
        const design = piece && itemDimensions(piece)
        const scale = section ? section.radius : piece.scale / 200
        const ratio = nextRadius / radius
        radius = nextRadius
        controls.minDistance = radius * 0.35
        if (index === inspectingIndex) {
          camera.position.sub(controls.target).multiplyScalar(ratio)
        } else if (section) {
          camera.position.set(0.36, 0.22, 1).setLength(fitDistance())
        } else {
          camera.position.set(0.6, 0.52, 1).applyAxisAngle(camera.up, -angleOf(piece)).setLength(fitDistance())
        }
        controls.target.set(centerX, section ? section.openings[0].wallHeight / 2 : design.height * scale / 2, centerZ)
        camera.position.add(controls.target)
        scene.fog ??= new THREE.Fog(0x27282b)
        floor.scale.set(5000 / plan.width, 5000 / plan.depth, 1)
      } else {
        radius = planRadius
        controls.minDistance = 50
        controls.reset()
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

    update.current = (items, active, choose, pieces, activePiece, choosePiece, inspect, finishes, walk, slot, links, finish) => {
      const focus = inspect ? pieces[activePiece] : null
      const geometry = focus ? { boxes: [], openings: [] } : planGeometry(items, imageWidth, imageHeight)
      const opening = inspect && !focus && geometry.openings.find(item => item.index === active && item.slot === (slot ?? 0))
      const section = opening && openingPreview(opening, centerX, centerZ)
      const index = focus ? activePiece : opening ? "opening:" + active + ":" + opening.slot : null
      const dimensions = focus && itemDimensions(focus)
      const nextRadius = dimensions ? Math.hypot(dimensions.width, dimensions.depth, dimensions.height) * focus.scale / 400
        : section ? section.radius : planRadius
      if (!meshes || inspectingIndex !== index || nextRadius !== radius) frame(index, focus, section, nextRadius)
      const zoom = finishes.target ? 1.27 : 1
      if (camera.zoom !== zoom) {
        camera.zoom = zoom
        camera.updateProjectionMatrix()
      }
      const parts = focus
        ? furnitureBoxes([{ ...focus, ...(focus.fit && { fit: { ...focus.fit, lift:0 } }),
          x: centerX / 500, y: centerZ / 500 }], { imageWidth: 1000, imageHeight: 1000 })
        : section ? [] : furnitureBoxes(pieces, { imageWidth, imageHeight })
      pickups = furnishings.update(parts, focus ? null : activePiece)
      const { boxes, openings } = section || geometry
      if (links !== previousFlights) {
        disposeStairs(stairs)
        stairs = createStairMesh(links)
        if (stairs) scene.add(stairs)
        previousFlights = links
      }
      const down = links.find(link => !link.up)
      if (stairs) stairs.visible = !inspect
      disposeCover(lid)
      lid = null
      if (walk && finish && finish !== "off") {
        const footprint = floorCover(items, finishes, { imageWidth, imageHeight })
        lid = createCeiling(footprint, levelRise({ walls: items }), finish, links.find(link => link.up))
        if (lid) scene.add(lid)
      }
      gridHelper.visible = !inspect && !down && !walk
      meshes = materials.update(boxes, items, section ? null : active, finishes, !!focus || !!section, slot, down)
      if (walk) floor.visible = true
      meshes.push(...fixtures.update(openings))
      select = choose
      pickItem = choosePiece
      pickSurface = finishes.onPick
      lights.invalidateShadows()
      renderer.shadowMap.needsUpdate = true
      draw()
    }
    const canvas = renderer.domElement
    const feed = { canvas, draw, ready: false, fade: 0 }
    if (capture) capture.current = feed
    const down = event => { start = event }
    function pick(event) {
      if (!controls.enabled || inspectingIndex !== null || !start || start.button !== 0 || start.pointerId !== event.pointerId ||
          Math.hypot(start.clientX - event.clientX, start.clientY - event.clientY) > 4) return
      const rect = canvas.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera({ x: (event.clientX - rect.left) / rect.width * 2 - 1,
        y: 1 - (event.clientY - rect.top) / rect.height * 2 }, camera)
      if (pickLight) {
        const index = lights.pick(ray)
        if (index !== undefined) pickLight(index)
        return
      }
      const [hit] = ray.intersectObjects(pickSurface ? [...meshes, floor] : [...meshes, ...pickups], false)
      const wall = hit?.object.userData.walls?.[hit.instanceId]
      if (pickSurface) {
        if (hit) pickSurface(wall, hit.point.x / plan.width, hit.point.z / plan.depth, pickedWallSide(hit))
      } else if (hit && wall === undefined) pickItem?.(hit.object.userData.indices[hit.instanceId])
      else select?.(wall ?? null, hit?.object.userData.slots?.[hit.instanceId])
    }
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointerup", pick)

    // Borrow the renderer and camera for the duration of the walk. Keep the
    // orbit target and zoom ratio separate from the eye-level camera.
    bridge.current = (world, buildViews) => {
      stairViews = buildViews(scene)
      const offset = camera.position.clone().sub(controls.target).divideScalar(homeDistance)
      controls.enabled = false
      gridHelper.visible = false
      camera.near = Math.min(0.25, world.radius * 0.1)
      camera.fov = 75
      camera.updateProjectionMatrix()
      return {
        canvas, feed,
        pose({ x, z, y = world.eye, heading, pitch } = world.player, fade = 0) {
          feed.ready = true
          feed.fade = fade
          camera.position.set(x, y, z)
          camera.rotation.set(pitch, -heading, 0, "YXZ")
          draw()
        },
        doors() {
          fixtures.update(world.openings)
          lights.invalidateShadows()
          renderer.shadowMap.needsUpdate = true
          draw()
        },
        stop() {
          feed.ready = false
          feed.fade = 0
          stairViews?.dispose()
          stairViews = null
          if (!update.current) return
          controls.enabled = true
          gridHelper.visible = true
          camera.near = 1
          camera.fov = 60
          homeDistance = fitDistance()
          camera.position.copy(offset).multiplyScalar(homeDistance).add(controls.target)
          camera.updateProjectionMatrix()
          controls.update()
          draw()
        },
      }
    }

    // ── Handle window resize ──────────────────────────────────────────────────
    const onResize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      frameCeiling(topCamera, w, h, plan)
      const zoomRatio = camera.position.distanceTo(controls.target) / homeDistance
      camera.aspect = w / h
      if (controls.enabled) homeDistance = fitDistance()
      controls.maxDistance = Math.max(2000, homeDistance * 1.5)
      camera.far = controls.maxDistance + 1000
      if (controls.enabled) camera.position.sub(controls.target).setLength(homeDistance * zoomRatio).add(controls.target)
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      draw()
    }
    const resize = new ResizeObserver(onResize)
    resize.observe(el)

    // ── Cleanup ───────────────────────────────────────────────────────────────
    return () => {
      bridge.current = null
      feed.recording?.stop()
      if (capture) capture.current = null
      projectTags.current = null
      landscape.current = null
      illuminate.current = null
      update.current = null
      cancelAnimationFrame(pending)
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointerup", pick)
      controls.removeEventListener("change", draw)
      resize.disconnect()
      controls.dispose()
      furnishings.dispose()
      fixtures.dispose()
      disposeStairs(stairs)
      disposeCover(lid)
      materials.dispose()
      gridHelper.dispose()
      floorGeo.dispose()
      floorMat.dispose()
      lights.dispose()
      renderer.dispose()
      if (el.contains(renderer.domElement)) {
        el.removeChild(renderer.domElement)
      }
    }
  }, [imageWidth, imageHeight, bridge, capture])

  useEffect(() => {
    if (tags) projectTags.current?.(ceiling)
  }, [tags, ceiling, imageWidth, imageHeight])

  useEffect(() => {
    if (!walkSite) return
    const site = landscape.current?.(walkSite)
    return () => site?.dispose()
  }, [walkSite, imageWidth, imageHeight])

  useEffect(() => {
    update.current?.(walls, selected, onSelect, furniture, activeItem, onItem, inspecting, styles, walking, activeSlot, flights ?? [], ceilingFinish)
  }, [walls, selected, onSelect, furniture, activeItem, onItem, inspecting, imageWidth, imageHeight, styles, walking, activeSlot, flights, ceilingFinish])

  useEffect(() => {
    illuminate.current?.(lighting, ceiling, selectedLight, walking, inspecting, onLightPick, placement)
  }, [lighting, ceiling, selectedLight, walking, inspecting, onLightPick, placement, imageWidth, imageHeight])

  return (
    <>
      <div ref={mountRef} style={{ width: "100%", height: "100%", background: "#111" }}/>
      <RoomTags ref={tagHost} tags={tags}/>
      {placement && <LightPlacement key={placement} mode={placement} selected={selectedLight} lighting={lighting}
        plan={{ imageWidth, imageHeight }} walls={walls} materials={styles} ceiling={ceiling}
        onPlace={onLightPick} done={finishPlacement}/>}
    </>
  )
}

export default FloorPlanViewer
