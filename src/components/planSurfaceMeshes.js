import * as THREE from "three"
import { finishes, finishStyle, originalFloor, originalWall } from "./planFinishes.js"
import { tileSize } from "./planTextures.js"
import { floorPixels } from "./floorTiles.js"

const rate = finish => 100 / (finish.size * finishStyle(finish).repeat)

// Map the sides in wall coordinates and the top in plan coordinates. Using
// the full instance transform keeps a continuous pattern across lintels.
function wallMapping(shader) {
  shader.vertexShader = "attribute float tileRate;\n" + shader.vertexShader.replace("#include <uv_vertex>", `
    #include <uv_vertex>
    vec3 p = (instanceMatrix * vec4(position, 1.0)).xyz;
    vec3 axis = normalize(abs(normal.x) > 0.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);
    vMapUv = tileRate * (abs(normal.y) > 0.5 ? p.xz : vec2(dot(p, axis), p.y));
  `)
}

function roomGeometry(room, unit) {
  const [outer, ...holes] = room.rings.map(points => points.map(p => new THREE.Vector2(p.x * unit, p.y * unit)))
  const indices = THREE.ShapeUtils.triangulateShape(outer, holes)
  const positions = [outer, ...holes].flat().flatMap(p => [p.x, 0, p.y])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(positions.length / 3 * 2), 2))
  // Earcut triangles face down in the XZ plane.
  geometry.setIndex(indices.flat().reverse())
  geometry.computeVertexNormals()
  return geometry
}

export function createPlanSurfaces(scene, floor, plan, unit) {
  const maps = new Map(), batches = new Map(), patches = new Map()
  // The floor and every room patch must have the same stairwell cutout.
  // Work in horizontal world coordinates so it survives texture changes.
  const opening = new THREE.Vector4(0, 0, -1, -1)
  function cutFloor(material) {
    if (material.userData.stairwell) return
    material.userData.stairwell = true
    material.onBeforeCompile = shader => {
      shader.uniforms.stairwell = { value: opening }
      shader.vertexShader = "varying vec2 floorXZ;\n" + shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nfloorXZ = (modelMatrix * vec4(position, 1.0)).xz;")
      shader.fragmentShader = "varying vec2 floorXZ; uniform vec4 stairwell;\n" +
        shader.fragmentShader.replace("#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\nif (all(lessThan(abs(floorXZ - stairwell.xy), stairwell.zw))) discard;")
    }
    material.needsUpdate = true
  }
  const transform = new THREE.Object3D()
  const color = new THREE.Color(), accent = new THREE.Color(0x52cfec)
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xff983f, depthTest: false, transparent: true, opacity: 0.95 }))
  outline.renderOrder = 10
  outline.frustumCulled = false
  scene.add(outline)

  const inUse = new Set()
  function texture(kind,tile) {
    if (kind === "solid") return null
    const key = tile ?? kind
    if (tile) inUse.add(key)
    if (!maps.has(key)) {
      const map = new THREE.DataTexture(floorPixels(kind,tile), tileSize, tileSize)
      map.colorSpace = THREE.SRGBColorSpace
      map.wrapS = map.wrapT = THREE.RepeatWrapping
      map.magFilter = THREE.LinearFilter
      map.minFilter = THREE.LinearMipmapLinearFilter
      map.generateMipmaps = true
      map.needsUpdate = true
      maps.set(key, map)
    }
    return maps.get(key)
  }

  function batch(kind, count) {
    const old = batches.get(kind)
    if (old && old.instanceMatrix.count >= count) return old
    const capacity = Math.max(16, count * 2)
    const geometry = new THREE.BoxGeometry()
    geometry.setAttribute("tileRate", new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1))
    const material = old?.material ?? new THREE.MeshStandardMaterial({
      map: texture(kind), roughness: finishes[kind].roughness,
    })
    if (material.map) material.onBeforeCompile = wallMapping
    if (old) {
      scene.remove(old)
      old.dispose()
      old.geometry.dispose()
    }
    const mesh = new THREE.InstancedMesh(geometry, material, capacity)
    mesh.castShadow = mesh.receiveShadow = true
    batches.set(kind, mesh)
    scene.add(mesh)
    return mesh
  }

  function cover(mesh, finish) {
    const { material, geometry } = mesh
    if (opening.z > 0) cutFloor(material)
    const map = texture(finish.kind,finish.tile)
    if (!!material.map !== !!map) material.needsUpdate = true
    material.map = map
    material.color.set(finish.color)
    material.roughness = finish.gloss === undefined ? finishStyle(finish).roughness : 1-finish.gloss/100
    const frequency = rate(finish)
    const rotation = finish.rotation ?? 0, aspect = finish.tile?.aspect ?? 1
    if (map && (mesh.userData.rate !== frequency || mesh.userData.rotation !== rotation || mesh.userData.aspect !== aspect)) {
      // The same plan-space origin keeps grain continuous across room seams.
      const angle = rotation*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle)
      const u = frequency/Math.min(1,aspect), v = frequency*Math.max(1,aspect)
      const { position, uv } = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const x = mesh === floor ? position.getX(i) + plan.width / 2 : position.getX(i)
        const z = mesh === floor ? plan.depth / 2 - position.getY(i) : position.getZ(i)
        uv.setXY(i, (x*c+z*s)*u, (z*c-x*s)*v)
      }
      uv.needsUpdate = true
      Object.assign(mesh.userData,{ rate:frequency,rotation,aspect })
    }
  }

  function removePatch(mesh) {
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.material.dispose()
  }

  function highlight(target, rooms, walls) {
    const [type, id] = target?.split(":") ?? []
    const points = []
    if (type === "room" && rooms[id]) {
      for (const ring of rooms[id].rings) {
        let a = ring.at(-1)
        for (const b of ring) {
          points.push(a.x * unit, 0, a.y * unit, b.x * unit, 0, b.y * unit)
          a = b
        }
      }
    }
    if (type === "wall" && walls[id]) {
      const { x1, x2, y1, y2, height = 0.08 } = walls[id]
      const a = [x1 * plan.width, 0, y1 * plan.depth], b = [x2 * plan.width, 0, y2 * plan.depth]
      const c = [a[0], height * 500, a[2]], d = [b[0], height * 500, b[2]]
      points.push(...a, ...b, ...b, ...d, ...d, ...c, ...c, ...a)
    }
    outline.visible = points.length > 0
    if (outline.visible) {
      outline.geometry.dispose()
      outline.geometry = new THREE.BufferGeometry()
      outline.geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
    }
  }

  return {
    update(boxes, walls, active, { surfaces, rooms, byRoom, target, enclosed }, inspecting, activeSlot, down) {
      inUse.clear()
      if (down && !inspecting) {
        opening.set(down.x, down.z, down.halfX, down.halfZ)
        cutFloor(floor.material)
      } else opening.set(0, 0, -1, -1)
      const groups = new Map()
      for (const box of boxes) {
        const finish = walls[box.index].finish ?? surfaces.walls ?? originalWall
        if (!groups.has(finish.kind)) groups.set(finish.kind, [])
        groups.get(finish.kind).push({ box, finish })
      }
      const visible = []
      for (const [kind, mesh] of batches) mesh.visible = groups.has(kind)
      for (const [kind, group] of groups) {
        const mesh = batch(kind, group.length)
        mesh.count = group.length
        mesh.userData.walls = group.map(entry => entry.box.index)
        mesh.userData.slots = group.map(entry => entry.box.slot)
        const density = mesh.geometry.attributes.tileRate
        group.forEach(({ box, finish }, i) => {
          transform.position.set(box.x, box.y, box.z)
          transform.rotation.y = box.angle
          transform.scale.set(box.length, box.height, box.thickness)
          transform.updateMatrix()
          mesh.setMatrixAt(i, transform.matrix)
          const selected = box.index === active && (activeSlot == null || box.slot === activeSlot)
          mesh.setColorAt(i, !target && selected ? accent : color.set(finish.color))
          density.setX(i, rate(finish))
        })
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = density.needsUpdate = true
        mesh.boundingSphere = null
        visible.push(mesh)
      }

      floor.visible = inspecting || !enclosed
      cover(floor, inspecting ? originalFloor : surfaces.floor ?? originalFloor)
      const floors = enclosed ? rooms.map((_, i) => [i, byRoom.get(i) ?? surfaces.floor]) : byRoom
      for (const [room, mesh] of patches) {
        const index = rooms.indexOf(room)
        if (index < 0 || (!enclosed && !byRoom.has(index))) {
          removePatch(mesh)
          patches.delete(room)
        }
        mesh.visible = !inspecting
      }
      if (!inspecting) for (const [i, finish] of floors) {
        const room = rooms[i]
        if (!patches.has(room)) {
          const mesh = new THREE.Mesh(roomGeometry(room, unit), new THREE.MeshStandardMaterial({
            polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
          }))
          mesh.position.y = floor.position.y
          mesh.receiveShadow = true
          scene.add(mesh)
          patches.set(room, mesh)
        }
        cover(patches.get(room), finish)
      }
      highlight(inspecting ? null : target, rooms, walls)
      for (const [key,map] of maps) {
        if (typeof key !== "string" && !inUse.has(key)) {
          map.dispose()
          maps.delete(key)
        }
      }
      return visible
    },
    dispose() {
      for (const mesh of batches.values()) {
        scene.remove(mesh)
        mesh.dispose()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      for (const mesh of patches.values()) removePatch(mesh)
      for (const map of maps.values()) map.dispose()
      removePatch(outline)
    },
  }
}
