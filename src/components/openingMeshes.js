import * as THREE from "three"
import { woodTexture } from "./furnitureMeshes.js"
import { openingParts } from "./openingParts.js"

function surface(kind) {
  if (kind === "glass") {
    // A soft diagonal reflection stays legible even without an environment map.
    const size = 64
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const t = (x - y * 0.44) / size
      const shine = (t > 0.04 && t < 0.12) || (t > 0.15 && t < 0.18)
      pixels.set([255, 255, 255, (shine ? 120 : 60) + y], (y * size + x) * 4)
    }
    const map = new THREE.DataTexture(pixels, size, size)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true
    return new THREE.MeshPhongMaterial({ map, transparent: true, depthWrite: false,
      specular: 0xffffff, shininess: 85 })
  }
  if (kind === "wood") {
    const map = woodTexture()
    map.rotation = Math.PI / 2
    return new THREE.MeshStandardMaterial({ map, roughness: 0.52 })
  }
  if (kind === "paint") return new THREE.MeshStandardMaterial({ roughness: 0.55 })
  return new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.48 })
}

// Batch hardware, trim, wood and glass across the entire plan. Each part
// retains the wall index for selection from either side of the opening.
export function createOpeningMeshes(scene) {
  const batches = new Map()
  const transform = new THREE.Object3D(), color = new THREE.Color()
  const allocate = (kind, count, old) => {
    const geometry = old?.geometry ?? (kind === "pin" ? new THREE.CylinderGeometry(0.5, 0.5, 1, 10) : new THREE.BoxGeometry())
    const mesh = new THREE.InstancedMesh(geometry, old?.material ?? surface(kind), Math.max(8, count * 2))
    if (old) {
      scene.remove(old)
      old.dispose()
    }
    mesh.castShadow = mesh.receiveShadow = kind !== "glass"
    batches.set(kind, mesh)
    scene.add(mesh)
    return mesh
  }
  return {
    update(openings) {
      const groups = new Map()
      for (const part of openingParts(openings)) {
        if (!groups.has(part.material)) groups.set(part.material, [])
        groups.get(part.material).push(part)
      }
      for (const [kind, mesh] of batches) mesh.visible = groups.has(kind)
      const visible = []
      for (const [kind, group] of groups) {
        let mesh = batches.get(kind)
        if (!mesh || group.length > mesh.instanceMatrix.count) mesh = allocate(kind, group.length, mesh)
        mesh.count = group.length
        mesh.userData.walls = group.map(p => p.index)
        mesh.userData.slots = group.map(p => p.slot)
        group.forEach((p, i) => {
          transform.position.set(p.x, p.y, p.z)
          transform.rotation.y = p.angle
          transform.scale.set(p.width, p.height, p.depth)
          transform.updateMatrix()
          mesh.setMatrixAt(i, transform.matrix)
          mesh.setColorAt(i, color.set(p.color).multiplyScalar(p.shade))
        })
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
        mesh.boundingSphere = null
        visible.push(mesh)
      }
      return visible
    },
    dispose() {
      for (const mesh of batches.values()) {
        scene.remove(mesh)
        mesh.dispose()
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.material.dispose()
      }
      batches.clear()
    },
  }
}
