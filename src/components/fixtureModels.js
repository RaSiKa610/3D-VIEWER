import * as THREE from "three"
import { tones } from "./floorLighting.js"

// One small falloff texture shared by every glow. No bloom render pass.
function softGlow(strip = false) {
  const size = 48, pixels = new Uint8Array(size*size*4)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u = Math.abs((x+0.5)*2/size-1), v = (y+0.5)/size
    const r = strip ? Math.hypot(Math.max(0,u-0.56)/0.44,1-v) : Math.hypot(u,2*v-1)
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-r)**(strip ? 2 : 3))],4*(y*size+x))
  }
  const map = new THREE.DataTexture(pixels,size,size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function fixtureAssets() {
  const cache = new Map()
  const assets = { glow:softGlow(), wash:softGlow(true), dispose() {
    assets.glow.dispose()
    assets.wash.dispose()
    for (const geometry of cache.values()) geometry.dispose()
  } }
  for (const [key,make] of Object.entries({
    box: () => new THREE.BoxGeometry(),
    plane: () => new THREE.PlaneGeometry(),
    pole: () => new THREE.CylinderGeometry(0.5,0.5,1,16),
    globe: () => new THREE.SphereGeometry(0.5,14,10),
    ring: () => new THREE.TorusGeometry(0.12,0.006,6,32).rotateX(Math.PI/2),
    shade: () => new THREE.CylinderGeometry(0.345,0.507,1.014,24),
  })) Object.defineProperty(assets,key,{ get() {
    if (!cache.has(key)) cache.set(key,make())
    return cache.get(key)
  } })
  return assets
}

// Each fixture has one light source, even when it has multiple globes.
export function fixtureModel(assets) {
  const body = new THREE.Group()
  const brass = new THREE.MeshStandardMaterial({ color:0xbf9058, metalness:0.42, roughness:0.36 })
  const glass = new THREE.MeshBasicMaterial()
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map:assets.glow, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true,
  }))
  let style, wash
  function part(shape, material, x,y,z, w,h,d) {
    const mesh = new THREE.Mesh(assets[shape],material)
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    body.add(mesh)
    return mesh
  }
  function build(kind) {
    body.clear()
    style = kind
    if (kind === "lamp") {
      part("shade",glass,0,0,0,1,0.74,1)
    } else if (kind === "strip") {
      // Spread the glow across the mounting surface without another shadow map.
      wash ??= new THREE.MeshBasicMaterial({ map:assets.wash, blending:THREE.AdditiveBlending,
        depthWrite:false, transparent:true })
      part("plane",wash,0,-0.175,-0.012,0.56,0.35,1)
      part("box",brass,0,0,-0.008,0.54,0.027,0.014)
      part("box",glass,0,0,0.002,0.525,0.018,0.012)
    } else if (kind === "sconce") {
      part("box",brass,0,0,-0.034,0.064,0.19,0.014)
      part("pole",glass,0,0,0,0.059,0.135,0.059)
      for (const y of [-0.07,0.07]) part("pole",brass,0,y,0,0.066,0.014,0.066)
    } else if (kind === "chandelier") {
      part("pole",brass,0,0.179,0,0.073,0.018,0.073)
      part("pole",brass,0,0.089,0,0.009,0.18,0.009)
      part("ring",brass,0,0,0,1,1,1)
      for (let i=0;i<3;i++) part("box",brass,0,0,0,0.24,0.009,0.009).rotation.y = Math.PI*i/3
      for (let i=0;i<6;i++) {
        const a = Math.PI*i/3
        part("globe",glass,Math.cos(a)*0.12,0,Math.sin(a)*0.12,0.063,0.063,0.063)
      }
    } else {
      part("pole",brass,0,0,0,0.15,0.02,0.15)
      part("pole",glass,0,-0.004,0,0.124,0.025,0.124)
    }
    body.add(glow)
  }
  return {
    body,
    update(light, index, plan, ceiling, on, selected) {
      const { kind = "ceiling", nx = 0, nz = 0, brightness } = light
      if (style !== kind) build(kind)
      const table = kind === "lamp", strip = kind === "strip", wall = kind === "sconce" || strip
      const h = wall ? light.height : ceiling
      const y = table ? light.bottom + light.height/2 : h * (strip ? 0.86 : wall ? 0.67 : kind === "chandelier" ? 0.81 : 0.964)
      body.position.set(light.x*plan.width, y, light.y*plan.depth)
      body.rotation.y = Math.atan2(nx,nz)
      body.scale.setScalar(table ? light.diameter : h)
      body.userData.index = index
      body.visible = !table || on
      brass.emissive.set(selected ? 0xff692a : 0x26190d)
      glass.color.set(on ? tones[light.tone] : 0x797b83)
      if (on) glass.color.lerp(new THREE.Color(0xffffff),brightness/275).multiplyScalar(0.35+brightness/115)
      glow.visible = on
      glow.position.set(0,0,wall ? 0.043 : 0)
      const size = table ? 2.8 : strip ? 0.88 : kind === "chandelier" ? 0.72 : 0.45
      glow.scale.set(size,strip ? 0.32 : size,1)
      glow.material.color.set(tones[light.tone])
      glow.material.opacity = brightness/210
      if (strip) {
        wash.color.copy(glow.material.color)
        wash.opacity = on ? brightness/225 : 0
      }
    },
    dispose() {
      brass.dispose()
      glass.dispose()
      glow.material.dispose()
      wash?.dispose()
    },
  }
}
