import { planRooms } from "./planRooms.js"
import { floorFlights } from "./stairs.js"
import { createFloorLayer } from "./floorLayer.js"
import { createRoof, createCeiling, disposeCover, floorCover } from "./coverMeshes.js"
import { createFacade, paintFacade } from "./landscapeMeshes.js"

// Only the whole-building view allocates the other levels. Keep the model
// centered so separating floors preserves the user's orbit target.
export function createBuildingModel(scene, levels, plan, roomResults) {
  const { imageWidth, imageHeight } = plan
  const unit = 500 / Math.max(imageWidth, imageHeight)
  const floors = levels.map((level, i) => {
    const { walls } = level
    const result = roomResults ? roomResults[i] : planRooms(walls, plan)
    const flights = floorFlights(levels, i, plan)
    const layer = createFloorLayer(scene, level, plan, result, flights)
    const { group, rise, geometry, rooms } = layer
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
        layer.dispose()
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
