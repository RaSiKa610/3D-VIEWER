import { useLayoutEffect } from "react"
import { useThree } from "@react-three/fiber"
import { castShadows, lightPosition } from "./lighting"

// Both comparison panes use the same rig, each with its own floor height.
export default function SceneLights({ model, lighting, shadows }) {
  const { stats, labels } = model
  const { intensity, angle, tint, shadow, exposure } = lighting
  const invalidate = useThree(state => state.invalidate)
  const enabled = shadows && stats.meshCount > 0
  useLayoutEffect(() => {
    if (enabled) return castShadows(labels.keys())
  }, [enabled, labels])
  useLayoutEffect(() => { invalidate() }, [invalidate, exposure, enabled])

  return (
    <>
      <ambientLight intensity={0.5}/>
      <directionalLight key={String(enabled)} position={lightPosition(angle)} color={tint}
        intensity={intensity / 50} castShadow={enabled}
        shadow-mapSize={[512, 512]} shadow-radius={3} shadow-normalBias={0.005}
        shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2}
        shadow-camera-near={5} shadow-camera-far={14}/>
      {enabled && (
        <mesh position={[0, -stats.size[1] * stats.scale / 2 - 0.003, 0]}
          rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
          <planeGeometry args={[10, 10]}/>
          <shadowMaterial transparent depthWrite={false} opacity={shadow / 100}/>
        </mesh>
      )}
    </>
  )
}
