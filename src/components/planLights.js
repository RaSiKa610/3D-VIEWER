import * as THREE from "three"
import { defaultLighting, lightLimit, tones } from "./floorLighting.js"

const skies = {
  day: { sky: 0xc3d8e6, background: 0x111111, ambient: 0xfff9f1, ground: 0xe3d6cb, bounce: 1.35,
    key: 0xfff6e9, power: 2.05, elevation: 55, fill: 0xe6efff, fillPower: 0.65 },
  dusk: { sky: 0xde977d, background: 0x241c29, ambient: 0xbbbdff, ground: 0xeaa67c, bounce: 0.78,
    key: 0xffa05b, power: 1.85, elevation: 18, fill: 0xbbcaff, fillPower: 0.32 },
  night: { sky: 0x132447, background: 0x070e1b, ambient: 0x97baff, ground: 0x697bab, bounce: 0.39,
    key: 0x8bb4ff, power: 0.45, elevation: 39, fill: 0xa7c1ff, fillPower: 0.16 },
}

function ceilingFixture(scene, disk, rim) {
  const spot = new THREE.SpotLight(0xffffff, 0, 0, Math.PI * 0.36, 0.78, 2)
  spot.castShadow = true
  spot.shadow.autoUpdate = false
  spot.shadow.needsUpdate = true
  spot.shadow.mapSize.set(256, 256)
  spot.shadow.bias = -0.0003
  const housing = new THREE.Mesh(rim, new THREE.MeshStandardMaterial({ color: 0x404448, roughness: 0.45 }))
  const diffuser = new THREE.Mesh(disk, new THREE.MeshBasicMaterial())
  const body = new THREE.Group()
  body.add(housing, diffuser)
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
      body.visible = true
      const x = light.x * plan.width, z = light.y * plan.depth
      const tint = tones[light.tone], on = light.on && enabled
      const h = height * 0.92
      spot.position.set(x, h, z)
      spot.target.position.set(x, 0, z)
      spot.color.set(tint)
      // Three uses inverse-square attenuation. Scale power with the distance
      // to the floor to keep equal brightness across different drawing sizes.
      spot.intensity = on ? h * h * 4.3 * light.brightness / 100 : 0
      spot.distance = h * 3
      spot.shadow.camera.near = h * 0.025
      spot.shadow.normalBias = h / 500
      body.position.set(x, h + height * 0.044, z)
      body.scale.setScalar(height * 0.075)
      body.userData.index = index
      housing.material.emissive.set(selected ? 0xff692a : 0x000000)
      diffuser.material.color.set(on ? tint : 0x595d67)
      if (on) diffuser.material.color.lerp(new THREE.Color(0xffffff), light.brightness / 300)
    },
    dispose() {
      scene.remove(spot, spot.target, body)
      spot.dispose()
      housing.material.dispose()
      diffuser.material.dispose()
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
  let disk, rim, halo, previous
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
    if (usePool && !disk) {
      disk = new THREE.CylinderGeometry(0.83, 0.83, 0.35, 20)
      rim = new THREE.CylinderGeometry(1, 1, 0.26, 20)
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
      const lamp = lamps[index] ??= ceilingFixture(scene, disk, rim)
      const light = lights[index]
      if (!light) {
        lamp.park()
        continue
      }
      const old = previous?.lights[index]
      if (!old || previous.height !== height || old.x !== light.x || old.y !== light.y) {
        lamp.spot.shadow.needsUpdate = true
        dirty = true
      }
      lamp.update(light, index, plan, height, enabled, selected === index)
    }
    if (halo) {
      const current = lamps[selected]
      halo.visible = !!current?.body.visible && !walking
      if (current) {
        halo.position.copy(current.body.position)
        halo.scale.copy(current.body.scale)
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
      const [hit] = ray.intersectObjects(lamps.filter(lamp => lamp.body.visible).map(lamp => lamp.body), true)
      return hit?.object.parent.userData.index
    },
    dispose() {
      for (const lamp of lamps) lamp.dispose()
      disk?.dispose()
      rim?.dispose()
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
