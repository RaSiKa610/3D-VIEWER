import { useEffect } from "react"
import { useThree } from "@react-three/fiber"
import { PMREMGenerator } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"

// Local reflection lighting also works offline.
function addStudioLighting(gl, scene, invalidate) {
  const room = new RoomEnvironment()
  const generator = new PMREMGenerator(gl)
  const studio = generator.fromScene(room, 0.04)
  const previous = scene.environment
  scene.environment = studio.texture
  generator.dispose()
  room.dispose()
  invalidate()
  return () => {
    if (scene.environment === studio.texture) scene.environment = previous
    studio.dispose()
  }
}

export default function StudioLight() {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => addStudioLighting(gl, scene, invalidate), [gl, scene, invalidate])
  return null
}
