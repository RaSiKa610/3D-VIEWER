import { useLayoutEffect, useState } from "react"
import { useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import { frameOrtho, makeOrtho, restoreCamera, sizeOrtho } from "./viewPresets.js"
import { resetView } from "./viewerControls"

// Keep the original perspective camera and canvas alive across projection
// changes. Fiber uses the active camera for raycasting and label projection.
export default function ViewerCamera({ controlsRef, request, stats, enabled, autoRotate }) {
  const { get, set, size, invalidate } = useThree()
  const [perspective] = useState(() => get().camera)
  const [home] = useState(() => perspective.position.clone())
  const [ortho] = useState(makeOrtho)
  const camera = request.preset || request.saved?.orthoZoom ? ortho : perspective

  useLayoutEffect(() => {
    sizeOrtho(ortho, size.width, size.height)
    invalidate()
  }, [ortho, size, invalidate])

  useLayoutEffect(() => {
    if (get().camera !== camera) set({ camera })
    if (!stats) return
    const controls = controlsRef.current
    if (request.saved) restoreCamera(controls, request.saved)
    else if (request.preset) frameOrtho(controls, request.preset.direction, stats.radius)
    else {
      controls.position0.copy(home)
      resetView(controls, stats.radius)
    }
    invalidate()
  }, [camera, controlsRef, get, home, invalidate, request, set, stats])

  return <OrbitControls ref={controlsRef} camera={camera} enabled={enabled}
    minDistance={0.02} maxDistance={100} minZoom={0.01} maxZoom={1e6}
    enableDamping autoRotate={autoRotate} autoRotateSpeed={2}/>
}
