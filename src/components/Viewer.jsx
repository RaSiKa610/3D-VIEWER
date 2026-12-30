import { Canvas, useLoader, useThree } from "@react-three/fiber"
import {
  OrbitControls,
  useGLTF,
  Environment,
  Html,
  useProgress,
  useAnimations,
} from "@react-three/drei"
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, DoubleSide } from "three"
import { OBJLoader } from "three-stdlib"
import { Box, Upload, ScanLine, Focus, Orbit, Lock, Unlock, Camera, RotateCcw, Play, Pause, X, Ruler, Check } from "lucide-react"
import { MeasureGuide, MeasureSettings } from "./MeasureTools"
import { addPoint, measurementLabel, pickPoint } from "./measurements"
import { headphones, disposeHeadphones } from "./headphones"
import StudioLight from "./StudioLight"
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useState, useRef, useMemo } from "react"
import { measureModel, setWireframe as applyWireframe } from "./modelUpload"
import { focusMesh, highlightMesh, isMeshClick, meshDetails, resetView, setPlayback, stopOrbit } from "./viewerControls"

const MeasurementMarks = lazy(() => import("./MeasurementMarks"))

/* ---------------- LOADER ---------------- */

function Loader() {
  const { progress } = useProgress()

  return (
    <Html center>
      <div className="loader">
        Loading... {progress.toFixed(0)}%
      </div>
    </Html>
  )
}

class LoadBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function FittedModel({ object, wireframe, onStats, onSelect, selected, onMeasure }) {
  const { position, scale, stats, labels } = useMemo(() => measureModel(object), [object])
  useEffect(() => { onStats(stats) }, [onStats, stats])
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    applyWireframe(object, wireframe)
    const restore = selected ? highlightMesh(selected.mesh) : undefined
    invalidate()
    return restore
  }, [object, wireframe, selected, invalidate])

  return (
    <group position={position} scale={scale}>
      <primitive object={object} onClick={event => {
        if (!isMeshClick(event)) return
        event.stopPropagation()
        if (onMeasure) {
          onMeasure(event)
          return
        }
        const mesh = event.object
        onSelect(current => current?.mesh === mesh ? null : {
          mesh, name: labels.get(mesh), ...meshDetails(mesh),
        })
      }} />
    </group>
  )
}

function GLTFModel({ url, onAnimationReady, playing, ...props }) {
  const { scene, animations } = useGLTF(url)
  const { actions } = useAnimations(animations, scene)
  const action = animations.length ? actions[animations[0].name] : null
  useEffect(() => {
    action?.play()
    onAnimationReady(Boolean(action))
    return () => { action?.stop() }
  }, [action, onAnimationReady])
  useEffect(() => {
    if (action) setPlayback(action, playing)
  }, [action, playing])
  return <FittedModel object={scene} {...props} />
}

function IndexedModel({ geometry, ...props }) {
  const mesh = useMemo(() => {
    const buffer = new BufferGeometry()
    buffer.setAttribute("position", new BufferAttribute(geometry.positions, 3))
    buffer.setAttribute("normal", new BufferAttribute(geometry.normals, 3))
    buffer.setIndex(new BufferAttribute(geometry.indices, 1))
    const object = new Mesh(buffer, new MeshStandardMaterial({ side: DoubleSide, roughness: 0.75 }))
    // Show the broad side of tall Z-up scans rather than looking along their length.
    buffer.computeBoundingBox()
    const { min, max } = buffer.boundingBox
    if (max.z - min.z > Math.max(max.y - min.y, max.x - min.x)) {
      object.rotation.x = -Math.PI / 2
    }
    return object
  }, [geometry])
  useEffect(() => () => {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }, [mesh])
  return <FittedModel object={mesh} {...props} />
}

function OBJModel({ url, ...props }) {
  const object = useLoader(OBJLoader, url)
  return <FittedModel object={object} {...props} />
}

function Sample({ finish, ...props }) {
  const object = useMemo(() => headphones(finish), [finish])
  useEffect(() => () => disposeHeadphones(object), [object])
  return <FittedModel object={object} {...props} />
}

/* ---------------- VIEWER ---------------- */

function Viewer({ upload, onReset }) {
  const [stats, setStats] = useState(null)
  const [wireframe, setWireframe] = useState(false)
  const [hasAnimation, setHasAnimation] = useState(false)
  const [isPlaying, setIsPlaying] = useState(true)
  const [autoRotate, setAutoRotate] = useState(false)
  const [environment, setEnvironment] = useState("local")
  const [selected, setSelected] = useState(null)
  const [locked, setLocked] = useState(false)
  const [measure, setMeasure] = useState(null)
  const [snap, setSnap] = useState(false)
  const [units, setUnits] = useState(() => {
    const source = upload.format === "glb" ? "m" : ""
    return { source, display: source }
  })
  const label = measure ? measurementLabel(measure, stats.scale, units) : ""

  const controlsRef = useRef()
  const canvasRef = useRef(null)

  const takeScreenshot = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement("a")
    link.download = "screenshot.png"
    link.href = canvas.toDataURL("image/png")
    link.click()
  }

  useEffect(() => {
    if (!selected && !measure) return
    function handleKey(event) {
      if (event.key === "Escape") {
        setMeasure(null)
        setSelected(null)
      }
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [selected, measure])

  const resetCamera = () => {
    const controls = controlsRef.current
    if (!controls || !stats) return
    setAutoRotate(false)
    resetView(controls, stats.radius)
  }

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !stats) return
    resetView(controls, stats.radius)
  }, [stats])

  const stopRotation = () => {
    setAutoRotate(false)
    if (controlsRef.current) stopOrbit(controlsRef.current)
  }

  function toggleMeasure() {
    if (measure) {
      setMeasure(null)
      return
    }
    stopRotation()
    setSelected(null)
    setMeasure({ mode: "distance", points: [] })
  }

  function handleMeasure(event) {
    const point = pickPoint(event, snap)
    setMeasure(current => addPoint(current, point))
  }

  const modelProps = {
    onStats: setStats, wireframe, onSelect: setSelected, selected,
    onMeasure: measure ? handleMeasure : null,
  }

  return (
    <div className="viewer-layout">

      <aside className="sidebar" aria-label="Model controls">
        <div className="sidebar-header">
          <Box size={23}/>
          <h1 title={upload.name}>{upload.name}</h1>
          <button className="measure-toggle" disabled={!stats} onClick={toggleMeasure} aria-pressed={!!measure}>
            {measure ? <><Check/>Done</> : <><Ruler/>Measure</>}
          </button>
        </div>
        {measure && (
          <MeasureSettings measure={measure} setMeasure={setMeasure} format={upload.format}
            size={stats.size} units={units} setUnits={setUnits} snap={snap} setSnap={setSnap}/>
        )}
        <div className="tool-group">
          <h2>Display</h2>
          <div className="toggle-row">
            <button aria-pressed={!wireframe} onClick={() => setWireframe(false)}><Box/>Solid</button>
            <button aria-pressed={wireframe} onClick={() => setWireframe(true)}><ScanLine/>Wireframe</button>
          </div>
          <label className="light-select">
            Lighting
            <select value={environment} onChange={e => setEnvironment(e.target.value)}>
              <option value="local">Softbox</option>
              {["city", "sunset", "night", "dawn", "warehouse", "studio"].map(name => (
                <option key={name} value={name}>{name[0].toUpperCase() + name.slice(1)}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="tool-group">
          <h2>Camera</h2>
          <button disabled={!stats || locked} onClick={resetCamera}><RotateCcw/>Reset camera</button>
          <button disabled={!stats || locked || !!measure} aria-pressed={autoRotate}
            onClick={() => autoRotate ? stopRotation() : setAutoRotate(true)}>
            <Orbit/>{autoRotate ? "Stop rotation" : "Auto rotate"}
          </button>
          <button disabled={!stats} aria-pressed={locked} onClick={() => {
            if (!locked) stopRotation()
            setLocked(!locked)
          }}>
            {locked ? <Unlock/> : <Lock/>}{locked ? "Unlock camera" : "Lock camera"}
          </button>
          {selected && (
            <button disabled={locked} onClick={() => {
              setAutoRotate(false)
              focusMesh(controlsRef.current, selected.mesh)
            }}><Focus/>Focus selected</button>
          )}
        </div>
        {hasAnimation && (
          <div className="tool-group">
            <h2>Animation</h2>
            <button disabled={!!measure} onClick={() => setIsPlaying(value => !value)}>
              {isPlaying && !measure ? <Pause/> : <Play/>}
              {measure ? "Paused for measurement" : isPlaying ? "Pause" : "Play"}
            </button>
          </div>
        )}
        <div className="tool-group actions">
          <button disabled={!stats} onClick={takeScreenshot}><Camera/>Screenshot</button>
          <button className="primary-btn" onClick={onReset}><Upload/>Open another</button>
        </div>
      </aside>

      <div className={measure ? "canvas-area measuring" : "canvas-area"}>
        {measure ? (
          <MeasureGuide measure={measure} setMeasure={setMeasure} label={label}/>
        ) : stats && (
          <div className="stats-panel" aria-live="polite">
            <div className="model-stats">
              <span>Meshes <b>{stats.meshCount.toLocaleString()}</b></span>
              <span>Vertices <b>{stats.vertexCount.toLocaleString()}</b></span>
              <span>Triangles <b>{stats.triangleCount.toLocaleString()}</b></span>
            </div>
            {selected && (
              <div className="selection">
                <span><strong>{selected.name}</strong> {selected.vertices.toLocaleString()} vertices · {selected.triangles.toLocaleString()} triangles</span>
                <button aria-label="Clear selection" onClick={() => setSelected(null)}><X/></button>
              </div>
            )}
          </div>
        )}

        <Canvas
          camera={{ position: upload.geometry ? [0, 0, 2.6] : [3, 3, 5], fov: 60, near: 0.01 }}
          onPointerMissed={event => {
            if (event.type === "click") setSelected(null)
          }}
          dpr={upload.geometry ? 1 : undefined}
          frameloop={upload.geometry && !autoRotate ? "demand" : "always"}
          gl={{ preserveDrawingBuffer: true }}
          ref={canvasRef}
        >
          <ambientLight intensity={0.5} />
          <directionalLight position={[5, 5, 5]} intensity={2} />
          <LoadBoundary key={environment} fallback={null}>
            <Suspense fallback={null}>
              {environment === "local" ? <StudioLight/> : <Environment preset={environment} />}
            </Suspense>
          </LoadBoundary>

          <LoadBoundary fallback={
            <Html center>
              <div role="alert" style={{ width: 260, textAlign: "center" }}>
                <p>Could not load {upload.name}. Choose a valid OBJ or GLB with mesh geometry.</p>
                <button className="primary-btn" onClick={onReset}>Choose another file</button>
              </div>
            </Html>
          }>
            <Suspense fallback={<Loader />}>
              {upload.sample ? (
                <Sample key={upload.sample} finish={upload.sample} {...modelProps}/>
              ) : upload.geometry ? (
                <IndexedModel geometry={upload.geometry} {...modelProps} />
              ) : upload.format === "obj" ? (
                <OBJModel url={upload.url} {...modelProps} />
              ) : (
                <GLTFModel
                  url={upload.url}
                  {...modelProps}
                  playing={isPlaying && !measure}
                  onAnimationReady={setHasAnimation}
                />
              )}
            </Suspense>
          </LoadBoundary>

          {measure && (
            <Suspense fallback={null}>
              <MeasurementMarks points={measure.points} label={label}/>
            </Suspense>
          )}
          <OrbitControls
            ref={controlsRef}
            enabled={!locked}
            minDistance={0.02}
            maxDistance={100}
            enableDamping
            autoRotate={autoRotate}
            autoRotateSpeed={2}
          />
        </Canvas>
      </div>

    </div>
  )
}

export default Viewer
