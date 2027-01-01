import test from "node:test"
import assert from "node:assert/strict"
import { Raycaster, Scene, Vector3 } from "three"
import { samplePlan } from "../src/components/floorEditing.js"
import { catalog, furnitureBoxes, itemLimit, newItem, sampleFurniture } from "../src/components/furniture.js"
import { createFurnitureMeshes } from "../src/components/furnitureMeshes.js"

const parts = items => furnitureBoxes(items, samplePlan)
const centered = kind => ({ ...newItem(kind), x: 0.5, y: 0.5 })

test("detailed designs preserve the original saved footprints and use bounded geometry", () => {
  const dimensions = {
    sofa: [182, 78], armchair: [74, 78], table: [136, 76], chair: [46, 48],
    bed: [145, 186], cabinet: [110, 57], desk: [114, 57], coffee: [85, 46],
    counter: [40, 30], drawers: [40, 30], sink: [40, 30], stove: [40, 30],
    fridge: [40, 30], corner: [30, 30], island: [90, 45],
    vanity: [60,28], toilet: [21,36], shower: [48,48], tub: [84,40], towels: [36,14], linen: [28,23],
    queen: [82,106], single: [49,106], nightstand: [25,23], wardrobe: [78,31], dresser: [58,24],
    bench: [60,22], lounge: [112,48], reading: [48,48], ottoman: [32,32], media: [96,22],
    bookshelf: [48,18], lowTable: [56,32], floorLamp: [21,21], rug: [118,82],
    curtains:[100,6],landscapeArt:[64,3],arches:[34,3],mirror:[44,3],
    treePot:[40,30],snakePlant:[18,16],floorVase:[28,20],
  }
  for (const [kind, design] of Object.entries(catalog)) {
    assert.deepEqual([design.width, design.depth], dimensions[kind], kind)
  }
  const pool = createFurnitureMeshes(new Scene())
  const meshes = pool.update(parts(sampleFurniture))
  let triangles = 0
  for (const { geometry, count, instanceMatrix, instanceColor } of meshes) {
    const { position, normal, uv } = geometry.attributes
    assert.ok(position.array.every(value => Math.abs(value) <= 0.50001))
    for (const attribute of [normal, uv, instanceMatrix, instanceColor]) {
      assert.ok(attribute.array.every(Number.isFinite))
    }
    triangles += count * geometry.index.count / 3
  }
  assert.ok(triangles < 20000)
  pool.dispose()
})

test("the closest visible part selects its own piece after moves and removal", () => {
  const pool = createFurnitureMeshes(new Scene())
  const ray = new Raycaster(new Vector3(250, 100, 175), new Vector3(0, -1, 0))
  function pick(items) {
    const meshes = pool.update(parts(items))
    const [hit] = ray.intersectObjects(meshes, false)
    return hit?.object.userData.indices[hit.instanceId]
  }
  for (const kind of Object.keys(catalog)) {
    const item = centered(kind)
    const moved = { ...item, x: 0.2, rotation: 37 }
    assert.equal(pick([moved, item]), 1, kind)
    assert.equal(pick([item, moved]), 0, kind)
    assert.equal(pick([moved]), undefined, kind)
  }
  assert.equal(pick([]), undefined)
  pool.dispose()
})

test("the maximum layout shares geometry and finishes, and teardown releases them", () => {
  const scene = new Scene()
  const pool = createFurnitureMeshes(scene)
  const first = pool.update(parts(sampleFurniture))
  const geometries = new Set(first.map(mesh => mesh.geometry))
  const surfaces = new Set(first.map(mesh => mesh.material))
  const maps = [...surfaces].map(material => material.map).filter(Boolean)
  assert.ok(first.length <= 8)
  assert.equal(maps.length, 2)
  assert.ok(maps.reduce((sum, map) => sum + map.image.data.byteLength, 0) <= 81920)
  const full = Array.from({ length: itemLimit }, (_, i) => sampleFurniture[i % sampleFurniture.length])
  const expanded = pool.update(parts(full), 4)
  assert.equal(expanded.length, first.length)
  assert.equal(scene.children.length, first.length)
  for (const mesh of expanded) {
    assert.ok(geometries.has(mesh.geometry))
    assert.ok(surfaces.has(mesh.material))
  }
  const assets = [...geometries, ...surfaces, ...maps, ...expanded]
  let disposed = 0
  for (const asset of assets) asset.addEventListener("dispose", () => disposed++)
  pool.update([])
  assert.ok(scene.children.every(mesh => !mesh.visible))
  pool.dispose()
  assert.equal(disposed, assets.length)
  assert.equal(scene.children.length, 0)
})
