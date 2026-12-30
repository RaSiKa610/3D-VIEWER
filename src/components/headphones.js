import {
  Group, Mesh, MeshStandardMaterial, LatheGeometry, Vector2, TorusGeometry,
  CylinderGeometry, TubeGeometry, CatmullRomCurve3, Vector3, BoxGeometry,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

// The demo is built from individually selectable parts, with shared finishes.
export function headphones(color) {
  const root = new Group()
  const finish = (color, roughness, metalness = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness })
  const lacquer = finish(color, 0.32, 0.24)
  const rubber = finish(0x17191b, 0.58)
  const pad = finish(0x27282a, 0.73)
  const dark = finish(0x08090a, 0.72)
  const metal = finish(0xb1b5bc, 0.27, 0.87)
  const graphite = finish(0x3b3d42, 0.34, 0.66)

  function part(group, name, geo, mat, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geo, mat)
    mesh.name = name
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  function box(group, name, mat, pos, dims, radius) {
    return part(group, name, new RoundedBoxGeometry(...dims, 3, radius), mat, ...pos)
  }
  function band(name, radius, thickness, width, angle, material) {
    // Bend a rounded rectangular section along a circular arc.
    const geometry = new BoxGeometry(thickness, 2 * radius * angle, width, 8, 84, 24)
    const p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const theta = p.getY(i) / radius
      const corner = thickness * 0.42
      const x = Math.sign(p.getX(i)) * Math.min(Math.abs(p.getX(i)), thickness / 2 - corner)
      const z = Math.sign(p.getZ(i)) * Math.min(Math.abs(p.getZ(i)), width / 2 - corner)
      const v = new Vector2(p.getX(i) - x, p.getZ(i) - z).clampLength(0, corner)
      const r = radius + x + v.x
      const s = Math.sin(theta), c = Math.cos(theta)
      p.setXYZ(i, r * s, 0.19 + r * c, -z - v.y)
    }
    geometry.computeVertexNormals()
    part(root, name, geometry, material)
  }
  band("Outer band", 1.61, 0.115, 0.51, 1.51, lacquer)
  band("Headband lining", 1.49, 0.19, 0.47, 1.1, rubber)
  band("Headband cushion", 1.407, 0.11, 0.435, 0.96, pad)
  for (const side of [-1, 1]) {
    const label = side > 0 ? "Left " : "Right "
    const join = new Group()
    join.name = label + "hinge assembly"
    root.add(join)
    join.position.set(side * 1.586, 0.41, 0)
    join.rotation.z = -side * 0.12
    const link = (name, mat, y, dims, r) => box(join, label + name, mat, [0, y, 0], dims, r)
    link("slider", metal, -0.13, [0.11, 0.8, 0.34], 0.04)
    link("upper hinge", lacquer, 0.11, [0.21, 0.47, 0.55], 0.07)
    link("hinge seam", dark, -0.12, [0.177, 0.04, 0.48], 0.015)
    link("lower hinge", graphite, -0.45, [0.21, 0.32, 0.46], 0.065)
    for (const end of [-1, 1]) {
      const points = [[1.52, 0.01, 0.04], [1.54, -0.012, 0.38], [1.49, -0.22, 0.68],
        [1.37, -0.59, 0.83], [1.3, -0.87, 0.84]]
      const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(side*x, y, end*z)))
      part(root, label + "yoke", new TubeGeometry(curve, 32, 0.065, 16, false), graphite)
      const pivot = part(root, label + "pivot", new CylinderGeometry(0.111, 0.111, 0.17, 48),
        metal, 1.3 * side, -0.87, end * 0.815)
      pivot.rotation.x = Math.PI / 2
    }
    const cup = new Group()
    cup.name = label + "ear cup"
    root.add(cup)
    cup.position.set(side * 1.28, -0.86, 0)
    cup.rotation.z = -side * 1.84
    cup.scale.z = 0.84
    const shell = (name, mat, profile) => part(cup, label + name,
      new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 96), mat)
    const ring = (name, mat, r, h, size) => {
      const edge = part(cup, label + name, new TorusGeometry(r, size, 10, 96), mat, 0, h)
      edge.rotation.x = Math.PI / 2
    }
    shell("ear cushion", pad, [[0.48,-0.22],[0.48,-0.49],[0.51,-0.58],[0.58,-0.65],[0.68,-0.682],
      [0.78,-0.68],[0.878,-0.64],[0.943,-0.575],[0.977,-0.48],[0.98,-0.33],[0.951,-0.25],[0.9,-0.205],[0.48,-0.22]])
    ring("cushion seam", rubber, 0.98, -0.4, 0.012)
    ring("stitching", graphite, 0.965, -0.51, 0.006)
    shell("driver", dark, [[0,-0.25],[0.905,-0.25],[0.953,-0.2],[0.95,-0.14],[0,-0.14]])
    shell("gasket", graphite, [[0.8,-0.17],[0.964,-0.17],[0.972,-0.12],[0.96,-0.07],[0.88,-0.06]])
    shell("enclosure", lacquer, [[0,-0.105],[0.907,-0.105],[0.954,-0.09],[0.986,-0.05],
      [0.995,0.02],[0.986,0.125],[0.955,0.213],[0.891,0.303],[0.78,0.39],[0.693,0.419],[0,0.42]])
    ring("outer trim", dark, 0.677, 0.415, 0.018)
    ring("brushed rim", metal, 0.653, 0.427, 0.011)
    shell("cover", lacquer, [[0.55,0.408],[0.64,0.414],[0.646,0.434],[0.61,0.455],[0,0.462]])
    for (let i = -1; i <= 1; i++) {
      const bar = box(cup, label + "badge", rubber, [side * 0.093 * i, 0.467, 0],
        [0.052, 0.024, i === 0 ? 0.38 : 0.246], 0.012)
      bar.rotation.y = side * 0.44
    }
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.055
      const port = part(cup, label + "vent", new CylinderGeometry(0.015, 0.015, 0.03, 12), dark,
        side * Math.cos(a) * 0.986, 0.073, Math.sin(a) * 0.986)
      port.rotation.z = Math.PI / 2
    }
  }
  return root
}

// The demo has known assembly directions. Keep the vents and badge together
// with their shells, and pull the concentric earcup layers along their axle.
const cupOffsets = {
  "ear cushion": 0.2, "cushion seam": 0.2, stitching: 0.2,
  driver: 0.95, gasket: 1.5, enclosure: 2.2, vent: 2.2,
  "outer trim": 2.8, "brushed rim": 3.25, cover: 3.85, badge: 4.2,
}

export function headphoneOffset(mesh) {
  const { name } = mesh
  if (name === "Outer band") return new Vector3(0, 2.6, 0)
  if (name === "Headband lining") return new Vector3(0, 1.85, 0)
  if (name === "Headband cushion") return new Vector3(0, 1.2, 0)
  const side = name.startsWith("Left ") ? 1 : -1
  const part = name.slice(name.indexOf(" ") + 1)
  if (part in cupOffsets) {
    return new Vector3(0, cupOffsets[part], 0).applyQuaternion(mesh.parent.quaternion)
      .add(new Vector3(0, -0.55, 0))
  }
  if (part === "yoke" || part === "pivot") {
    const end = part === "pivot" ? mesh.position.z : mesh.geometry.boundingBox.min.z
    return new Vector3(side * 0.85, 0.06, (end < -0.1 ? -1 : 1) * (part === "pivot" ? 1.2 : 0.55))
  }
  const rise = { slider: 0.65, "upper hinge": 1.2, "hinge seam": 0.9, "lower hinge": 0.24 }
  return new Vector3(side * 0.6, rise[part], 0)
}

export function disposeHeadphones(root) {
  const materials = new Set()
  root.traverse(node => {
    if (!node.isMesh) return
    node.geometry.dispose()
    materials.add(node.material)
  })
  for (const material of materials) material.dispose()
}
