import * as THREE from "three"
import { stairColors } from "./stairs.js"

// One instanced batch for treads, risers, stringers, posts and handrails.
export function createStairMesh(flights) {
  if (!flights.length) return null
  const boxes = []
  for (const f of flights) {
    const { steps, finish } = f.stair
    const tread = f.run / steps, step = f.rise / steps
    const wood = stairColors[finish], metal = "#343a43"
    const thickness = Math.min(tread, step, f.width / 5) * 0.25
    const rail = Math.min(f.width * 0.78, f.rise * 0.36)
    const slope = Math.atan2(f.rise, f.run)
    const add = (u, v, y, length, height, depth, color, tilt = 0) => {
      boxes.push({ x: f.x + f.dx * u - f.dz * v, z: f.z + f.dz * u + f.dx * v,
        y: y - (f.up ? 0 : f.rise), yaw: -f.angle, tilt, length, height, depth, color })
    }
    for (let i = 0; i < steps; i++) {
      const u = (i + 0.5) * tread - f.run / 2
      add(u, 0, (i + 1) * step - thickness / 2, tread, thickness, f.width, wood)
      add(u - (tread - thickness) / 2, 0, i * step + (step - thickness) / 2,
        thickness, step - thickness, f.width * 0.98, finish === "stone" ? "#898680" : "#785337")
    }
    for (const side of [-1, 1]) {
      const v = side * (f.width - thickness * 2) / 2
      const length = Math.hypot(f.run, f.rise)
      add(0, v, f.rise / 2, length, 2 * thickness, thickness, metal, slope)
      add(0, v, f.rise / 2 + rail + step / 2, length, thickness * 1.4, thickness * 1.4, wood, slope)
      const posts = Math.ceil(steps / 3)
      for (let i = 0; i <= posts; i++) {
        const t = (0.5 + Math.round(i * (steps - 1) / posts)) / steps
        add((t - 0.5) * f.run, v, f.rise * t + (step + rail) / 2, thickness, rail, thickness, metal)
      }
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.65 }), boxes.length)
  const transform = new THREE.Object3D(), color = new THREE.Color()
  boxes.forEach((b, index) => {
    transform.position.set(b.x, b.y, b.z)
    transform.rotation.set(0, b.yaw, b.tilt, "YXZ")
    transform.scale.set(b.length, b.height, b.depth)
    transform.updateMatrix()
    mesh.setMatrixAt(index, transform.matrix)
    mesh.setColorAt(index, color.set(b.color))
  })
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export function disposeStairs(mesh) {
  if (!mesh) return
  mesh.removeFromParent()
  mesh.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
}
