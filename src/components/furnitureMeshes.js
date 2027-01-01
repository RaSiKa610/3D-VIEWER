import * as THREE from "three"

// Each row describes a rounded horizontal cross section, from the bottom up.
// The heights, breadths and offsets are fractions of a part's bounding box.
function profile(radius, rows) {
  const positions = [], uv = [], indices = []
  const segments = radius > 0.3 ? 5 : 3
  const stride = 4 * (segments + 1)
  for (const [y, width, depth, offset = 0] of rows) {
    for (let corner = 0; corner < 4; corner++) {
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (0.5 - radius)
      const cz = (corner < 2 ? 1 : -1) * (0.5 - radius)
      for (let i = 0; i <= segments; i++) {
        const angle = (corner + i / segments) * Math.PI / 2
        const x = (cx + radius * Math.cos(angle)) * width
        const z = (cz + radius * Math.sin(angle)) * depth + offset
        positions.push(x, y, z)
        uv.push(x + z * 0.18, z + y * 0.6)
      }
    }
  }
  const top = (rows.length - 1) * stride
  const center = positions.length / 3
  for (const row of [rows[0], rows.at(-1)]) {
    positions.push(0, row[0], row[3] ?? 0)
    uv.push((row[3] ?? 0) * 0.18, (row[3] ?? 0) + row[0] * 0.6)
  }
  for (let i = 0; i < stride; i++) {
    const next = (i + 1) % stride
    indices.push(center, i, next, center + 1, top + next, top + i)
    for (let row = 0; row < top; row += stride) {
      const a = row + i, b = row + next
      indices.push(a, a + stride, b, b, a + stride, b + stride)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const bevel = [[-0.5, 0.98, 0.97], [-0.4, 1, 1], [0.4, 1, 1], [0.5, 0.98, 0.97]]
const shapes = {
  pot: () => new THREE.CylinderGeometry(0.5,0.39,1,16),
  rod: () => new THREE.CylinderGeometry(0.5,0.5,1,12).rotateZ(Math.PI/2),
  medallion: () => new THREE.CylinderGeometry(0.5,0.5,1,36).rotateX(Math.PI/2),
  silver: () => new THREE.CylinderGeometry(0.5,0.5,1,36).rotateX(Math.PI/2),
  peak: () => new THREE.ConeGeometry(Math.SQRT1_2,1,4,1,false,Math.PI/4),
  leaf: () => new THREE.SphereGeometry(0.5,10,6),
  pleat: () => {
    const geometry = new THREE.BoxGeometry(1,1,1,8,1,1)
    const pos = geometry.attributes.position
    for (let i=0; i<pos.count; i++) {
      const ripple = 0.44*Math.cos(pos.getX(i)*Math.PI*2)
      pos.setZ(i,pos.getZ(i)*0.1+ripple)
    }
    geometry.computeVertexNormals()
    return geometry
  },
  shade: () => new THREE.CylinderGeometry(0.34,0.5,1,24),
  rug: () => new THREE.BoxGeometry(1,1,1),
  basin: () => profile(0.42, [
    [-0.5,0.68,0.62], [-0.44,0.76,0.72], [0.36,0.99,0.99], [0.46,1,1],
    [0.5,0.98,0.98], [0.5,0.88,0.83], [0.44,0.86,0.8], [-0.12,0.75,0.66], [-0.24,0.7,0.61],
  ]),
  seat: () => new THREE.TorusGeometry(0.412,0.088,8,28).rotateX(Math.PI/2).scale(1,1/0.176,1),
  glass: () => new THREE.BoxGeometry(1,1,1),
  solid: () => new THREE.BoxGeometry(1, 1, 1),
  grain: () => new THREE.BoxGeometry(1, 1, 1),
  disc: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  leg: () => new THREE.CylinderGeometry(0.5, 0.31, 1, 10),
  wood: () => profile(0.07, bevel),
  oval: () => profile(0.44, bevel),
  metal: () => profile(0.1, bevel),
  pad: () => profile(0.12, [
    [-0.5, 0.88, 0.88], [-0.43, 0.97, 0.97], [-0.34, 1, 1],
    [0.32, 1, 1], [0.43, 0.97, 0.97], [0.5, 0.88, 0.88],
  ]),
  cushion: () => profile(0.18, [
    [-0.5, 0.78, 0.78], [-0.34, 0.96, 0.96], [-0.05, 1, 1],
    [0.23, 0.98, 0.98], [0.43, 0.83, 0.83], [0.5, 0.48, 0.48],
  ]),
  back: () => profile(0.24, [
    [-0.5, 0.78, 0.52, 0.12], [-0.36, 0.98, 0.8, 0.1], [0.05, 1, 0.88],
    [0.38, 0.95, 0.76, -0.12], [0.5, 0.76, 0.44, -0.15],
  ]),
  bow: () => {
    const shape = new THREE.BoxGeometry(1, 1, 1, 10, 1, 1)
    const p = shape.attributes.position
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, p.getZ(i) * 0.5 + 2 * p.getX(i) ** 2 - 0.25)
    }
    shape.computeVertexNormals()
    return shape
  },
}

// Small, repeatable surface finishes. Mipmaps filter them in the overhead view.
function texture(size, sample) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const light = sample(x, y)
      const i = 4 * (y * size + x)
      data[i] = data[i + 1] = data[i + 2] = light
      data[i + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function woodGrain(x, y) {
  const u = Math.PI * x / 64, v = Math.PI * y / 64
  const grain = v * 14 + 1.5 * Math.sin(u + 2 * Math.sin(v)) + 0.45 * Math.sin(3 * u + v)
  return 233 + 10 * Math.sin(grain) + 7 * Math.sin(grain * 3) + 5 * Math.sin(57 * v + u)
}

export function woodTexture() {
  return texture(128, woodGrain)
}

function weave(x, y) {
  return 218 + ((13 * x + 7 * y + 5 * x * y) % 23) + 14 * ((x + y) % 2)
}

// One instanced mesh per profile, shared across every piece in the layout.
export function createFurnitureMeshes(scene) {
  const batches = new Map()
  const fabric = new THREE.MeshStandardMaterial({ roughness: 0.96 })
  // Match the room finish's depth offset so thin rugs stay above it at oblique angles.
  let rug
  let silver
  const metal = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.24 })
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.58 })
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.16 })
  const transform = new THREE.Object3D()
  const color = new THREE.Color()
  function allocate(shape, count, old) {
    const geometry = old?.geometry ?? shapes[shape]()
    if (old) {
      scene.remove(old)
      old.dispose()
    }
    const timber = ["wood", "leg", "oval", "grain"].includes(shape)
    if (shape === "silver" && !silver) {
      // Soft diagonal reflections without a second camera or render target.
      const map = texture(64,(x,y) => {
        const p = x - 0.55*y
        return p > 2 && p < 9 || p > 11 && p < 13 ? 255 : 158 + y*1.35
      })
      silver = new THREE.MeshStandardMaterial({ map,roughness:0.18,metalness:0.1 })
    }
    const material = shape === "silver" ? silver : timber ? wood : shape === "glass" ? glass :
      ["metal", "solid", "disc", "seat", "basin"].includes(shape) ? metal : fabric
    if (timber && !wood.map) wood.map = woodTexture()
    if (material === fabric && !fabric.map) {
      fabric.map = texture(64, weave)
      fabric.map.repeat.set(2, 2)
    }
    if (shape === "rug" && !rug) {
      rug = fabric.clone()
      rug.polygonOffset = true
      rug.polygonOffsetFactor = -1
      rug.polygonOffsetUnits = -2
    }
    const mesh = new THREE.InstancedMesh(geometry, shape === "rug" ? rug : material, Math.max(8, count * 2))
    mesh.receiveShadow = shape !== "glass"
    mesh.castShadow = mesh.receiveShadow && shape !== "rug"
    scene.add(mesh)
    batches.set(shape, mesh)
    return mesh
  }

  return {
    update(parts, active) {
      const groups = new Map()
      for (const part of parts) {
        if (!groups.has(part.shape)) groups.set(part.shape, [])
        groups.get(part.shape).push(part)
      }
      for (const [shape, mesh] of batches) mesh.visible = groups.has(shape)
      const visible = []
      for (const [shape, group] of groups) {
        let mesh = batches.get(shape)
        if (!mesh || group.length > mesh.instanceMatrix.count) mesh = allocate(shape, group.length, mesh)
        mesh.count = group.length
        mesh.userData.indices = group.map(p => p.itemIndex)
        group.forEach((p, i) => {
          transform.position.set(p.x, p.y, p.z)
          transform.rotation.set(0,p.angle,p.tilt ?? 0,"YXZ")
          transform.scale.set(p.length, p.height, p.thickness)
          transform.updateMatrix()
          mesh.setMatrixAt(i, transform.matrix)
          color.set(p.color).multiplyScalar(p.shade)
          if (p.itemIndex === active) color.lerp(highlight, 0.19)
          mesh.setColorAt(i, color)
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
      }
      batches.clear()
      wood.map?.dispose()
      fabric.map?.dispose()
      wood.dispose()
      glass.dispose()
      metal.dispose()
      fabric.dispose()
      rug?.dispose()
      silver?.map.dispose()
      silver?.dispose()
    },
  }
}

const highlight = new THREE.Color(0x52cfec)
