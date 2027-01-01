import * as THREE from "three"
import { defaultLighting, lightLimit, tones, wallLight } from "./floorLighting.js"
import { fixtureAssets, fixtureModel } from "./fixtureModels.js"

const skies = {
  day: { sky: 0xc3d8e6, background: 0x111111, ambient: 0xfff9f1, ground: 0xe3d6cb, bounce: 1.35,
    key: 0xfff6e9, power: 2.05, elevation: 55, fill: 0xe6efff, fillPower: 0.65 },
  dusk: { sky: 0xde977d, background: 0x241c29, ambient: 0xbbbdff, ground: 0xeaa67c, bounce: 0.78,
    key: 0xffa05b, power: 1.85, elevation: 18, fill: 0xbbcaff, fillPower: 0.32 },
  night: { sky: 0x132447, background: 0x070e1b, ambient: 0x97baff, ground: 0x697bab, bounce: 0.39,
    key: 0x8bb4ff, power: 0.45, elevation: 39, fill: 0xa7c1ff, fillPower: 0.16 },
}

function fixture(scene, assets) {
  const spot = new THREE.SpotLight(0xffffff, 0, 0, Math.PI * 0.36, 0.78, 2)
  spot.castShadow = true
  spot.shadow.autoUpdate = false
  spot.shadow.needsUpdate = true
  spot.shadow.mapSize.set(256, 256)
  spot.shadow.bias = -0.0003
  const model = fixtureModel(assets)
  const { body } = model
  scene.add(spot, spot.target, body)
  return {
    spot, body,
    park() {
      body.visible = false
      spot.intensity = 0
      spot.position.set(0, -10, 0)
      spot.target.position.set(0, -11, 0)
      spot.distance = 1
    },
    update(light, index, plan, height, enabled, selected) {
      const { kind, nx = 0, nz = 0 } = light
      const lamp = kind === "lamp", wall = wallLight(kind), strip = kind === "strip"
      const tint = tones[light.tone], on = light.on && enabled
      model.update(light,index,plan,height,on,selected)
      // Start just beyond the shade so the shade and lamp stem cannot
      // shadow the entire beam. Aim out into the room from a wall.
      const offset = lamp ? 0.49*light.diameter : wall ? light.height*0.04 : 0
      const x = body.position.x + nx*offset, z = body.position.z + nz*offset
      const h = lamp ? light.bottom*0.98 : wall ? body.position.y : height*(kind === "chandelier" ? 0.77 : 0.92)
      const reach = h*(lamp ? 0.65 : strip ? 1.07 : wall ? 0.45 : 0)
      spot.position.set(x, h, z)
      spot.target.position.set(x + nx*reach, 0, z + nz*reach)
      spot.angle = Math.PI * (strip ? 0.27 : lamp ? 0.39 : 0.36)
      spot.penumbra = wall || lamp ? 0.93 : 0.78
      spot.color.set(tint)
      // Three uses inverse-square attenuation. Scale power with the distance
      // to the floor to keep equal brightness across different drawing sizes.
      const power = lamp ? 2.8 : strip ? 2 : wall ? 2.5 : kind === "chandelier" ? 6 : 4.3
      spot.intensity = on ? h * h * power * light.brightness / 100 : 0
      spot.distance = h * (lamp ? 3.6 : 3)
      spot.shadow.camera.near = h * 0.025
      spot.shadow.normalBias = h / 500
    },
    dispose() {
      scene.remove(spot, spot.target, body)
      spot.dispose()
      model.dispose()
    },
  }
}

export function createPlanLights(scene, plan) {
  scene.background ??= new THREE.Color()
  const centerX = plan.width / 2, centerZ = plan.depth / 2
  const ambient = new THREE.HemisphereLight()
  const sun = new THREE.DirectionalLight()
  const fill = new THREE.DirectionalLight()
  sun.target.position.set(centerX, 0, centerZ)
  sun.castShadow = true
  sun.shadow.autoUpdate = false
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.00015
  sun.shadow.radius = 2
  fill.position.set(-2, 1, -1)
  scene.add(ambient, sun, sun.target, fill)
  const lamps = []
  let assets, halo, previous
  function update(settings, height, selected, walking, inspecting) {
    // Inspect individual objects under consistent studio light.
    const { mode, direction, lights, enabled } = inspecting ? defaultLighting : settings
    const sky = skies[mode]
    scene.background.set(inspecting ? 0x27282b : walking ? sky.sky : sky.background)
    ambient.color.set(sky.ambient)
    ambient.groundColor.set(sky.ground)
    ambient.intensity = sky.bounce
    sun.color.set(sky.key)
    sun.intensity = sky.power
    fill.color.set(sky.fill)
    fill.intensity = sky.fillPower
    const azimuth = direction * Math.PI / 180, elevation = sky.elevation * Math.PI / 180
    const distance = 650 * Math.cos(elevation)
    sun.position.set(centerX + distance * Math.sin(azimuth), 650 * Math.sin(elevation),
      centerZ + distance * Math.cos(azimuth))

    // Three compiles material programs for each distinct number of lights
    // and shadow samplers. Allocate a stable pool only for lit plans or the
    // lighting editor, then reuse its slots for placement and undo.
    const usePool = !inspecting && (lights.length > 0 || selected != null)
    if (usePool && !assets) {
      assets = fixtureAssets()
      halo = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.62, 32),
        new THREE.MeshBasicMaterial({ color: 0xff763d, side: THREE.DoubleSide }))
      halo.rotation.x = -Math.PI / 2
      scene.add(halo)
    }
    const sunlightChanged = !previous || previous.mode !== mode || previous.direction !== direction
    if (sunlightChanged) sun.shadow.needsUpdate = true
    let dirty = sunlightChanged
    if (!usePool) while (lamps.length) lamps.pop().dispose()
    for (let index = 0; usePool && index < lightLimit; index++) {
      if (!lamps[index]) dirty = true
      const lamp = lamps[index] ??= fixture(scene, assets)
      const light = lights[index]
      if (!light || light.blocked) {
        lamp.park()
        continue
      }
      const old = previous?.lights[index]
      if (!old || old.blocked || previous.height !== height ||
          ["x","y","kind","nx","nz","height","diameter"].some(k => old[k] !== light[k]) ||
          (light.kind === "lamp" && enabled && light.on && !lamp.body.visible)) {
        lamp.spot.shadow.needsUpdate = true
        dirty = true
      }
      lamp.update(light, index, plan, height, enabled, selected === index)
    }
    if (halo) {
      const current = lamps[selected]
      halo.visible = !!current && !!lights[selected] && !lights[selected].blocked && !walking
      if (halo.visible) {
        halo.position.copy(current.body.position)
        const kind = lights[selected].kind
        halo.scale.setScalar(kind === "lamp" ? lights[selected].diameter*0.48 :
          height*(kind === "chandelier" ? 0.13 : 0.075))
      }
    }
    previous = { mode, direction, height, lights }
    return dirty
  }
  return {
    sun, update,
    invalidateShadows() {
      sun.shadow.needsUpdate = true
      for (const lamp of lamps) if (lamp.body.visible) lamp.spot.shadow.needsUpdate = true
    },
    pick(ray) {
      // An unlit lamp shows the original fabric shade. Retain its pick target.
      const [hit] = ray.intersectObjects(lamps.filter((lamp,i) => lamp.body.visible ||
        (previous.lights[i]?.kind === "lamp" && !previous.lights[i].blocked))
        .flatMap(lamp => lamp.body.children.filter(mesh => mesh.isMesh && !mesh.material.transparent)), false)
      return hit?.object.parent.userData.index
    },
    dispose() {
      for (const lamp of lamps) lamp.dispose()
      assets?.dispose()
      if (halo) {
        scene.remove(halo)
        halo.geometry.dispose()
        halo.material.dispose()
      }
      scene.remove(ambient, sun, sun.target, fill)
      sun.dispose()
    },
  }
}
