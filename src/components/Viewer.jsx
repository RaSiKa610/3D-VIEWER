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
import { Component, Suspense, useEffect, useState, useRef, useMemo } from "react"
import { measureModel, setWireframe as applyWireframe } from "./modelUpload"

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

function FittedModel({ object, wireframe, onStats, onSelect }) {
  const { position, scale, stats } = useMemo(() => measureModel(object), [object])
  useEffect(() => { onStats(stats) }, [onStats, stats])
  const invalidate = useThree(state => state.invalidate)
  useEffect(() => {
    applyWireframe(object, wireframe)
    invalidate()
  }, [object, wireframe, invalidate])

  return (
    <group position={position} scale={scale}>
      <primitive object={object} onClick={event => {
        event.stopPropagation()
        onSelect(event.object)
      }} />
    </group>
  )
}

function GLTFModel({ url, onAnimationReady, ...props }) {
  const { scene, animations } = useGLTF(url)
  const { actions } = useAnimations(animations, scene)
  useEffect(() => {
    const action = animations.length ? actions[animations[0].name] : null
    action?.play()
    onAnimationReady(action)
    return () => { action?.stop() }
  }, [animations, actions, onAnimationReady])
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
  const [animation, setAnimation] = useState(null)
  const [isPlaying, setIsPlaying] = useState(true)
  const [autoRotate, setAutoRotate] = useState(false)
  const [environment, setEnvironment] = useState("city")
  const [selectedMesh, setSelectedMesh] = useState(null)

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

  const toggleAnimation = () => {
    if (!animation) return
    isPlaying ? animation.stop() : animation.play()
    setIsPlaying(!isPlaying)
  }

  const resetCamera = () => {
    controlsRef.current?.reset()
  }

  const handleSelect = (mesh) => {
    if (!mesh.isMesh) return

    if (selectedMesh?.material?.emissive) {
      selectedMesh.material.emissive.set(0x000000)
    }

    if (mesh.material?.emissive) {
      mesh.material.emissive.set(0x4444ff)
    }

    setSelectedMesh(mesh)
  }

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
          <button onClick={() => setWireframe(!wireframe)}>
            {wireframe ? "Normal" : "Wireframe"}
          </button>

          <select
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
          <button onClick={resetCamera}>Reset Camera</button>
          <button onClick={() => setAutoRotate(!autoRotate)}>
            {autoRotate ? "Stop Rotate" : "Auto Rotate"}
          </button>
        </div>

        {animation && (
          <div className="tool-group">
            <h4>Animation</h4>
            <button onClick={toggleAnimation}>
              {isPlaying ? "Pause" : "Play"}
            </button>
          </div>
        )}

        <div className="tool-group">
          <h4>Export</h4>
          <button onClick={takeScreenshot}>Screenshot</button>
        </div>

        <div className="tool-group">
          <button onClick={onReset}>Upload New</button>
        </div>

      </div>

      {/* CANVAS AREA */}
      <div className="canvas-area">

        {stats && (
          <div className="stats-panel">
            <p>Meshes: {stats.meshCount}</p>
            <p>Vertices: {stats.vertexCount}</p>
            {selectedMesh && (
              <p>Selected: {selectedMesh.name || "Unnamed Mesh"}</p>
            )}
          </div>
        )}

        <Canvas
          camera={{ position: upload.geometry ? [0, 0, 2.6] : [3, 3, 5], fov: 60 }}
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
                <IndexedModel
                  geometry={upload.geometry}
                  onStats={setStats}
                  wireframe={wireframe}
                  onSelect={handleSelect}
                />
              ) : upload.format === "obj" ? (
                <OBJModel
                  url={upload.url}
                  onStats={setStats}
                  wireframe={wireframe}
                  onSelect={handleSelect}
                />
              ) : (
                <GLTFModel
                  url={upload.url}
                  onStats={setStats}
                  wireframe={wireframe}
                  onSelect={handleSelect}
                  onAnimationReady={setAnimation}
                />
              )}
            </Suspense>
          </LoadBoundary>

          <OrbitControls
            ref={controlsRef}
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
