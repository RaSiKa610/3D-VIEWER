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
import { Component, Suspense, useEffect, useLayoutEffect, useState, useRef, useMemo } from "react"
import { measureModel, setWireframe as applyWireframe } from "./modelUpload"
import { focusMesh, highlightMesh, isMeshClick, meshDetails, resetView, setPlayback, stopOrbit } from "./viewerControls"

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

function FittedModel({ object, wireframe, onStats, onSelect, selected }) {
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

/* ---------------- VIEWER ---------------- */

function Viewer({ upload, onReset }) {
  const [stats, setStats] = useState(null)
  const [wireframe, setWireframe] = useState(false)
  const [hasAnimation, setHasAnimation] = useState(false)
  const [isPlaying, setIsPlaying] = useState(true)
  const [autoRotate, setAutoRotate] = useState(false)
  const [environment, setEnvironment] = useState("city")
  const [selected, setSelected] = useState(null)
  const [locked, setLocked] = useState(false)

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
    if (!selected) return
    function handleKey(event) {
      if (event.key === "Escape") setSelected(null)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [selected])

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

  const modelProps = { onStats: setStats, wireframe, onSelect: setSelected, selected }

  return (
    <div className="viewer-layout">

      {/* SIDEBAR */}
      <div className="sidebar">

        <div className="sidebar-header">
          <h3>3D Viewer</h3>
          <span>{upload.name}</span>
        </div>

        <div className="tool-group">
          <h4>Display</h4>
          <button aria-pressed={wireframe} onClick={() => setWireframe(!wireframe)}>
            {wireframe ? "Normal" : "Wireframe"}
          </button>

          <select
            aria-label="Lighting environment"
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
          >
            <option value="city">City</option>
            <option value="sunset">Sunset</option>
            <option value="night">Night</option>
            <option value="dawn">Dawn</option>
            <option value="warehouse">Warehouse</option>
            <option value="studio">Studio</option>
          </select>
        </div>

        <div className="tool-group">
          <h4>Camera</h4>
          <button disabled={!stats || locked} onClick={resetCamera}>Reset Camera</button>
          <button disabled={!stats || locked} aria-pressed={autoRotate}
            onClick={() => autoRotate ? stopRotation() : setAutoRotate(true)}>
            {autoRotate ? "Stop Rotate" : "Auto Rotate"}
          </button>
          <button disabled={!stats} aria-pressed={locked} onClick={() => {
            if (!locked) stopRotation()
            setLocked(!locked)
          }}>
            {locked ? "Unlock Camera" : "Lock Camera"}
          </button>
          {selected && (
            <button disabled={locked} onClick={() => {
              setAutoRotate(false)
              focusMesh(controlsRef.current, selected.mesh)
            }}>Focus Selected</button>
          )}
        </div>

        {hasAnimation && (
          <div className="tool-group">
            <h4>Animation</h4>
            <button onClick={() => setIsPlaying(value => !value)}>
              {isPlaying ? "Pause" : "Play"}
            </button>
          </div>
        )}

        <div className="tool-group">
          <h4>Export</h4>
          <button disabled={!stats} onClick={takeScreenshot}>Screenshot</button>
        </div>

        <div className="tool-group">
          <button onClick={onReset}>Upload New</button>
        </div>

      </div>

      {/* CANVAS AREA */}
      <div className="canvas-area">

        {stats && (
          <div className="stats-panel" aria-live="polite">
            <p>Meshes: {stats.meshCount}</p>
            <p>Vertices: {stats.vertexCount}</p>
            <p>Triangles: {stats.triangleCount}</p>
            {selected && (
              <>
                <p><strong>Selected: {selected.name}</strong></p>
                <p>{selected.vertices} vertices · {selected.triangles} triangles</p>
                <p>Click again or press Esc to clear</p>
              </>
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
              <Environment preset={environment} />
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
              {upload.geometry ? (
                <IndexedModel geometry={upload.geometry} {...modelProps} />
              ) : upload.format === "obj" ? (
                <OBJModel url={upload.url} {...modelProps} />
              ) : (
                <GLTFModel
                  url={upload.url}
                  {...modelProps}
                  playing={isPlaying}
                  onAnimationReady={setHasAnimation}
                />
              )}
            </Suspense>
          </LoadBoundary>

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
