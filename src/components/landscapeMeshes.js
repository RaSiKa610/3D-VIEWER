import * as THREE from "three"
import { grounds, facades, siteSize } from "./landscape.js"
import { roomAt, finishes } from "./planFinishes.js"
import { texturePixels, tileSize } from "./planTextures.js"

function texture(kind) {
  const map = new THREE.DataTexture(texturePixels(kind), tileSize, tileSize)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Skin only the outward faces of wall boxes. Lintels and sill sections
// already have the correct dimensions for each door and window.
export function facadeGeometry(boxes, rooms, plan) {
  const { unit } = siteSize(plan)
  const positions = [], uv = []
  for (const box of boxes) {
    const { x, z, angle, length, height, thickness, y } = box
    const c = Math.cos(angle), s = Math.sin(angle)
    const inside = sign => roomAt(rooms, (x + sign * s * 0.1) / unit, (z + sign * c * 0.1) / unit) !== -1
    const plus = inside(1), minus = inside(-1)
    if (plus && minus) continue
    // For disconnected scan segments use the side facing away from the plan center.
    const side = plus ? -1 : minus ? 1 :
      (x - plan.imageWidth * unit / 2) * s + (z - plan.imageHeight * unit / 2) * c >= 0 ? 1 : -1
    const offset = side * (thickness / 2 + 0.08)
    for (const [u, v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
      const run = u * side * length / 2
      const top = y + v * height / 2
      positions.push(x + c * run + s * offset, top, z - s * run + c * offset)
      uv.push(x * c - z * s + run, top)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return geometry
}

export function createFacade(boxes, rooms, plan) {
  const mesh = new THREE.Mesh(facadeGeometry(boxes, rooms, plan), new THREE.MeshStandardMaterial())
  mesh.name = "Facade"
  mesh.receiveShadow = true
  mesh.material.polygonOffset = true
  mesh.material.polygonOffsetFactor = -1
  mesh.material.polygonOffsetUnits = -1
  return mesh
}

export function paintFacade(mesh, finish) {
  const { kind, color } = facades[finish]
  const mat = mesh.material
  mat.map?.dispose()
  mat.map = texture(kind)
  mat.map.repeat.setScalar(1 / finishes[kind].repeat)
  mat.color.set(color)
  mat.roughness = finishes[kind].roughness
  mat.needsUpdate = true
}

// All landscaping uses four shared primitive shapes. Grouping by shape keeps
// the draw count independent of tree, flower and fence counts.
function parts(kind, emit) {
  const block = (...args) => emit("box", ...args)
  const bush = (...args) => emit("leaf", ...args)
  if (kind === "tree") {
    emit("log", "#735037", 0, 27, 0, 3.2, 55, 3.2)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, h = 45 + 4 * i
      const x = Math.cos(a) * 14, z = Math.sin(a) * 14
      emit("log", "#835b3c", x / 2, h - 11, z / 2, 1.6, 25, 1.6, -a, -0.65)
      bush(["#527946","#699447","#83aa50"][i % 3], x, h, z, 15, 16, 15)
    }
    bush("#92b45b", 0, 76, 0, 17, 16, 18)
  } else if (kind === "pine") {
    emit("log", "#79543a", 0, 15, 0, 2.7, 30, 2.7)
    for (let i = 0; i < 4; i++)
      emit("cone", ["#224f41","#34644e","#427958","#598f68"][i], 0, 32 + 16 * i, 0, 20 - i * 3.5, 40, 20 - i * 3.5, i)
  } else if (kind === "hedge") {
    block("#39603b", 0, 9, 0, 65, 17, 15)
    for (let i = 0; i < 8; i++) bush(i % 2 ? "#538541" : "#689840", -26 + i * 7.4, 14, 0, 8, 7 + i % 3, 9)
  } else if (kind === "flowers") {
    block("#695343", 0, 2, 0, 60, 4, 22)
    for (let i = 0; i < 16; i++) {
      const x = (i % 8) * 7.2 - 25, z = i < 8 ? -4 : 4
      bush("#4f7e3f", x, 6, z, 5, 4, 5)
      bush(["#ffb940","#e16673","#f8edc3","#b084cb"][i % 4], x, 10 + i % 3, z, 2.9, 2.7, 2.9)
    }
  } else if (kind === "fence") {
    for (const x of [-38, 0, 38]) block("#78573c", x, 14, 0, 4, 28, 6)
    for (let i = 0; i < 5; i++) block(i % 2 ? "#bf9061" : "#ab7a51", 0, 4 + i * 5, 0, 80, 4.2, 3)
  } else if (kind === "bench") {
    for (const x of [-18, 18]) {
      block("#363d3c", x, 6, 0, 3, 12, 14)
      block("#363d3c", x, 16, -7, 3, 16, 2)
    }
    for (let i = 0; i < 4; i++) block("#d09759", 0, 12, -6 + i * 4, 48, 1.8, 3.5)
    for (const y of [17, 22]) block("#b27845", 0, y, -6, 48, 4, 2)
  } else if (kind === "pool") {
    block("#d9d6c5", 0, 0.8, 0, 114, 1.6, 70)
    block("#2495a4", 0, 1.65, 0, 105, 0.15, 61)
    block("#4cc6ce", 0, 1.8, 0, 100, 0.16, 56)
    for (let i = 0; i < 3; i++) block("#96dee0", -45 + i * 6, 1.94, 0, 5, 0.12, 55)
    for (let i = 0; i < 16; i++)
      block("#96e6e3", -19 + (i * 13) % 65, 1.91, -23 + (i * 19) % 46, 3 + i % 5, 0.06, 0.6, 0.4)
  } else if (kind === "path") {
    for (let i = 0; i < 4; i++) block("#dad4c1", 0, 0.55, -30 + i * 20, 40, 1.1, 17)
  } else if (kind === "patio") {
    block("#746956", 0, 0.5, 0, 100, 1, 90)
    for (let i = 0; i < 20; i++)
      block(i % 3 ? "#d0bc9d" : "#dbc9ad", -40 + i % 5 * 20, 1, -33.75 + Math.floor(i / 5) * 22.5, 19.3, 0.8, 21.8)
  }
}

export function createLandscape(scene, plan) {
  const root = new THREE.Group()
  root.name = "Landscape"
  scene.add(root)
  const { width, depth } = siteSize(plan)
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 12, depth), new THREE.MeshStandardMaterial({ color: "#715947" }))
  base.position.y = -7
  const ground = new THREE.Mesh(new THREE.BoxGeometry(width, 3, depth), new THREE.MeshStandardMaterial())
  ground.position.y = -1.6
  ground.receiveShadow = true
  root.add(base, ground)
  const geometry = {
    box: new THREE.BoxGeometry(), leaf: new THREE.IcosahedronGeometry(1, 1),
    cone: new THREE.ConeGeometry(1, 1, 10), log: new THREE.CylinderGeometry(0.7, 1, 1, 8),
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true })
  const batches = new Map()
  const transform = new THREE.Object3D(), local = new THREE.Object3D()
  const color = new THREE.Color()
  let previous
  function update(yard) {
    if (previous?.ground !== yard.ground) {
      ground.material.map?.dispose()
      ground.material.map = texture(yard.ground === "gravel" ? "carpet" : "concrete")
      ground.material.map.repeat.set(width / 85, depth / 85)
      ground.material.color.set(grounds[yard.ground])
      ground.material.needsUpdate = true
    }
    if (previous?.items !== yard.items) {
      const lists = { box: [], leaf: [], log: [], cone: [] }
      yard.items.forEach(({ kind, x, z, size, rotation }, index) => {
        transform.position.set(x, 0, z)
        transform.rotation.y = rotation * Math.PI / 180
        transform.scale.setScalar(size / 100)
        transform.updateMatrix()
        parts(kind, (shape, tint, x, y, z, sx, sy, sz, yaw = 0, tilt = 0) => {
          local.position.set(x, y, z)
          local.rotation.set(0, yaw, tilt)
          local.scale.set(sx, sy, sz)
          local.updateMatrix()
          lists[shape].push({ index, tint, matrix: local.matrix.clone().premultiply(transform.matrix) })
        })
      })
      for (const [shape, list] of Object.entries(lists)) {
        let batch = batches.get(shape)
        if (!list.length && !batch) continue
        if (!batch || list.length > batch.instanceMatrix.count) {
          if (batch) { root.remove(batch); batch.dispose() }
          batch = new THREE.InstancedMesh(geometry[shape], mat, Math.max(32, 2 * list.length))
          batch.castShadow = batch.receiveShadow = true
          root.add(batch)
          batches.set(shape, batch)
        }
        batch.count = list.length
        batch.userData.indices = list.map(p => p.index)
        list.forEach(({ matrix, tint }, i) => {
          batch.setMatrixAt(i, matrix)
          batch.setColorAt(i, color.set(tint))
        })
        batch.instanceMatrix.needsUpdate = batch.instanceColor.needsUpdate = true
        batch.boundingSphere = null
      }
    }
    previous = yard
  }
  return {
    root, update,
    pick(ray, maxDistance = Infinity) {
      const [hit] = ray.intersectObjects([...batches.values()], false)
      return hit && hit.distance < maxDistance ? hit.object.userData.indices[hit.instanceId] : null
    },
    dispose() {
      root.removeFromParent()
      for (const batch of batches.values()) batch.dispose()
      for (const shape of Object.values(geometry)) shape.dispose()
      mat.dispose()
      for (const piece of [ground, base]) {
        piece.geometry.dispose()
        piece.material.map?.dispose()
        piece.material.dispose()
      }
    },
  }
}
