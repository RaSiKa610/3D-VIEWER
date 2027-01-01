import * as THREE from "three"
import { planGeometry } from "./planGeometry.js"
import { planRooms } from "./planRooms.js"
import { locateFinishes, originalFloor, roomLimit } from "./planFinishes.js"
import { createPlanSurfaces } from "./planSurfaceMeshes.js"
import { furnitureBoxes } from "./furniture.js"
import { createFurnitureMeshes } from "./furnitureMeshes.js"
import { createOpeningMeshes } from "./openingMeshes.js"
import { createStairMesh, disposeStairs } from "./stairMeshes.js"
import { floorFlights, levelRise } from "./stairs.js"
import { createRoof, createCeiling, disposeCover, floorCover } from "./coverMeshes.js"
import { createFacade, paintFacade } from "./landscapeMeshes.js"

// Only the whole-building view allocates the other levels. Keep the model
// centered so separating floors preserves the user's orbit target.
export function createBuildingModel(scene, levels, plan, roomResults) {
  const { imageWidth, imageHeight } = plan
  const unit = 500 / Math.max(imageWidth, imageHeight)
  const floors = levels.map((level, i) => {
    const { walls, furniture, surfaces } = level
    const geometry = planGeometry(walls, imageWidth, imageHeight)
    const group = new THREE.Group()
    group.position.set(-geometry.width / 2, 0, -geometry.depth / 2)
    scene.add(group)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(geometry.width, geometry.depth),
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(geometry.width / 2, -0.04, geometry.depth / 2)
    group.add(floor)
    const finishes = createPlanSurfaces(group, floor, geometry, unit)
    const result = roomResults ? roomResults[i] : planRooms(walls, plan)
    const rooms = result?.rooms ?? []
    const enclosed = !!rooms.length && !result.open && rooms.length <= roomLimit
    const flights = floorFlights(levels, i, plan)
    const down = flights.find(f => !f.up)
    if (down) {
      // Surface cutouts use world X/Z. The building is centered at the origin.
      down.x -= geometry.width / 2
      down.z -= geometry.depth / 2
    }
    finishes.update(geometry.boxes, walls, null, {
      surfaces: { ...surfaces, floor: surfaces.floor ?? originalFloor },
      rooms, enclosed, byRoom: locateFinishes(rooms, surfaces, plan),
    }, false, null, down)
    const pieces = createFurnitureMeshes(group)
    pieces.update(furnitureBoxes(furniture, plan), null)
    const fixtures = createOpeningMeshes(group)
    fixtures.update(geometry.openings)
    const stair = createStairMesh(flights.filter(f => f.up))
    if (stair) group.add(stair)
    const rise = levelRise(level)
    let footprint, ceiling, roof, previous, facadeMesh, previousFacade
    return {
      group, rise,
      finish(name) {
        if (previousFacade === name) return
        previousFacade = name
        if (!name || name === "original") {
          disposeCover(facadeMesh)
          facadeMesh = null
        } else {
          if (!facadeMesh) {
            facadeMesh = createFacade(geometry.boxes, rooms, plan)
            group.add(facadeMesh)
          }
          paintFacade(facadeMesh, name)
        }
      },
      cover(settings) {
        if (previous === settings) return roof?.userData.height ?? 0
        if (settings && footprint === undefined) footprint = floorCover(walls, result, plan)
        if (previous?.ceiling !== settings?.ceiling) {
          disposeCover(ceiling)
          ceiling = settings && createCeiling(footprint, rise, settings.ceiling, flights.find(f => f.up))
          if (ceiling) group.add(ceiling)
        }
        if (i === levels.length - 1 && ["style", "pitch", "rotate", "finish"].some(key => previous?.[key] !== settings?.[key])) {
          disposeCover(roof)
          roof = settings && createRoof(footprint, rise, settings, walls)
          if (roof) group.add(roof)
        }
        previous = settings
        return roof?.userData.height ?? 0
      },
      dispose() {
        disposeCover(facadeMesh)
        disposeCover(roof)
        disposeCover(ceiling)
        disposeStairs(stair)
        fixtures.dispose()
        pieces.dispose()
        finishes.dispose()
        floor.geometry.dispose()
        floor.material.dispose()
        scene.remove(group)
      },
    }
  })
  return {
    get groundY() { return floors[0].group.position.y },
    // Only check occlusion when committing a site click. A pointer aimed
    // at the roof must not drop an object on the lawn behind the house.
    nearestSurface(ray) {
      const objects = []
      for (const { group } of floors) group.traverseVisible(child => {
        if (child.isMesh && (child.name === "Roof" || child.name === "Ceiling" ||
            child.name === "Facade" || child.userData.walls)) objects.push(child)
      })
      return ray.intersectObjects(objects, false)[0]?.distance ?? Infinity
    },
    arrange(gap, settings, facade) {
      const height = floors.reduce((total, f) => total + f.rise + f.cover(settings), 0) + gap * (floors.length - 1)
      let y = -height / 2
      for (const { group, rise, finish } of floors) {
        finish(facade)
        group.position.y = y
        y += rise + gap
      }
      return Math.hypot(imageWidth * unit, imageHeight * unit, height) / 2
    },
    dispose() { floors.forEach(f => f.dispose()) },
  }
}
