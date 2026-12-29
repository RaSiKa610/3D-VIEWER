import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Canvas, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import { Box, Move3d, Expand, RotateCcw, ScanLine } from "lucide-react"
import WebGLGuard from "./WebGLGuard"
import { disposeHeadphones, headphones } from "./headphones"
import { setWireframe } from "./modelUpload"
import StudioLight from "./StudioLight"

const colors = [
  ["Tangerine", "#ff681c"],
  ["Porcelain", "#eee6d7"],
  ["Graphite", "#48505b"],
]

function Product({ color, wire }) {
  const model = useMemo(() => headphones(color), [color])
  const { width, height } = useThree(state => state.viewport)
  const invalidate = useThree(state => state.invalidate)
  useEffect(() => () => disposeHeadphones(model), [model])
  useEffect(() => {
    setWireframe(model, wire)
    invalidate()
  }, [model, wire, invalidate])
  return (
    <group scale={Math.min(width, height) / 4.55} rotation={[0.22, -0.85, -0.29, "ZYX"]}>
      <primitive object={model}/>
    </group>
  )
}

export default function Demo() {
  const [finish, setFinish] = useState(0)
  const [wire, setWire] = useState(false)
  const controls = useRef(null)
  return (
    <section className="demo" aria-label="Interactive sample">
      <WebGLGuard>
        <div className="stage">
          <div className="reticle" aria-hidden="true"><i/><i/><i/><i/></div>
          <div className="stage-label"><span/> Live preview</div>
          <Link className="expand icon-btn" aria-label="Inspect sample in model viewer" title="Open in model viewer"
            to={"/viewer?sample=studio&finish=" + colors[finish][1].slice(1)}><Expand size={18}/></Link>
          <div className="hero-object">
            <Canvas frameloop="demand" camera={{ position: [0, 0, 9], fov: 28 }} dpr={[1, 2]}>
              <StudioLight/>
              <directionalLight position={[2, 4, 5]} intensity={2.3}/>
              <directionalLight position={[-4, 2, -3]} intensity={4.8}/>
              <Product color={colors[finish][1]} wire={wire}/>
              <OrbitControls ref={controls} enablePan={false} enableZoom={false} enableDamping={false}/>
            </Canvas>
          </div>
          <div className="drag-hint"><Move3d size={16}/> Drag to rotate</div>
        </div>
        <div className="demo-tools">
          <div className="demo-name"><Box size={20}/><span>Studio headphones</span></div>
          <div className="swatches" aria-label="Sample finish">
            {colors.map(([name, color], index) => (
              <button key={name} style={{ "--swatch": color }} title={name} aria-label={name}
                aria-pressed={index === finish} onClick={() => setFinish(index)}/>
            ))}
          </div>
          <div className="demo-actions">
            <button className="icon-btn" aria-label="Wireframe" title="Wireframe" aria-pressed={wire}
              onClick={() => setWire(!wire)}><ScanLine size={19}/></button>
            <button className="icon-btn" aria-label="Reset sample view" title="Reset view"
              onClick={() => controls.current?.reset()}><RotateCcw size={17}/></button>
          </div>
        </div>
      </WebGLGuard>
    </section>
  )
}
