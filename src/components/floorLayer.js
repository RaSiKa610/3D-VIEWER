import * as THREE from "three"
import { planGeometry } from "./planGeometry.js"
import { locateFinishes, originalFloor, roomLimit } from "./planFinishes.js"
import { createPlanSurfaces } from "./planSurfaceMeshes.js"
import { furnitureBoxes } from "./furniture.js"
import { createFurnitureMeshes } from "./furnitureMeshes.js"
import { createOpeningMeshes } from "./openingMeshes.js"
import { createStairMesh, disposeStairs } from "./stairMeshes.js"
import { levelRise } from "./stairs.js"

// A building overview uses centered floors. During a walk, keep the adjacent
// floor in plan coordinates and reuse the flight already in the active scene.
export function createFloorLayer(scene, level, plan, result, flights, joining) {
  const { imageWidth, imageHeight } = plan
  const unit = 500 / Math.max(imageWidth, imageHeight)
  const { walls, furniture, surfaces } = level
  const geometry = planGeometry(walls, imageWidth, imageHeight)
  const group = new THREE.Group()
  if (!joining) group.position.set(-geometry.width / 2, 0, -geometry.depth / 2)
  scene.add(group)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(geometry.width, geometry.depth),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(geometry.width / 2, -0.04, geometry.depth / 2)
  group.add(floor)
  const finishes = createPlanSurfaces(group, floor, geometry, unit)
  const rooms = result?.rooms ?? []
  const enclosed = !!rooms.length && !result.open && rooms.length <= roomLimit
  const down = flights.find(f => !f.up)
  // Surface cutouts use world X/Z, including any centering offset.
  const cutout = down && { ...down, x: down.x + group.position.x, z: down.z + group.position.z }
  finishes.update(geometry.boxes, walls, null, {
    surfaces: { ...surfaces, floor: surfaces.floor ?? originalFloor },
    rooms, enclosed, byRoom: locateFinishes(rooms, surfaces, plan),
  }, false, null, cutout)
  const pieces = createFurnitureMeshes(group)
  pieces.update(furnitureBoxes(furniture, plan), null)
  const fixtures = createOpeningMeshes(group)
  fixtures.update(geometry.openings)
  if (joining) {
    floor.visible = true
    floor.receiveShadow = true
    group.position.y = joining.up ? joining.rise : -joining.rise
  }
  const stair = createStairMesh(flights.filter(f => joining ? f.stair !== joining.stair : f.up))
  if (stair) group.add(stair)
  const rise = levelRise(level)
  return {
    group, rise, geometry, rooms,
    dispose() {
      disposeStairs(stair)
      fixtures.dispose()
      pieces.dispose()
      finishes.dispose()
      floor.geometry.dispose()
      floor.material.dispose()
      scene.remove(group)
    },
  }
}
