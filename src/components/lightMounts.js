import { angleOf, itemParts, itemScale } from "./furniture.js"
import { wallLight } from "./floorLighting.js"
import { wallOpenings } from "./wallOpenings.js"

function segment(wall, plan) {
  const scale = 500 / Math.max(plan.imageWidth,plan.imageHeight)
  const w = plan.imageWidth * scale, d = plan.imageHeight * scale
  const dx = (wall.x2 - wall.x1)*w, dz = (wall.y2 - wall.y1)*d
  const length = Math.hypot(dx,dz)
  return { w,d, length, x: wall.x1*w, z: wall.y1*d, u: dx/length, v: dz/length,
    half: (wall.thickness || 0.016)*250, height: (wall.height ?? 0.08)*500 }
}

function wallPose(mount, wall, line) {
  const { u,v,w,d,length,height,half } = line
  const { side, t, kind } = mount
  const reach = height * (kind === "strip" ? 0.28 : 0.055)
  if (Math.min(t,1-t)*length < reach ||
      wallOpenings(wall).some(o => (Math.abs(o.center-t)-o.width/2)*length < reach)) return null
  const nx = -v*side, nz = u*side
  const offset = half + height*(kind === "strip" ? 0.015 : 0.04)
  const x = (line.x + t*length*u + nx*offset)/w, y = (line.z + t*length*v + nz*offset)/d
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null
  return { x,y,nx,nz,height }
}

// Choose the face the pointer is on in drawing space, including diagonal walls.
export function snapFixture(point, kind, plan, walls) {
  let near = Infinity, closest
  walls.forEach((wall,index) => {
    const line = segment(wall,plan)
    const { w,d,u,v,length,half,height } = line
    if (!length) return
    const dx = point.x*w-line.x, dz = point.y*d-line.z
    const t = (dx*u + dz*v)/length, distance = dz*u - dx*v
    const gap = Math.abs(distance) - half
    if (t < 0 || t > 1 || gap > height*0.29 || gap >= near) return
    near = gap
    const mount = { kind, wall: index, t, side: distance < 0 ? -1 : 1 }
    const pose = wallPose(mount,wall,line)
    closest = pose && { point: { x:pose.x, y:pose.y }, mount, height }
  })
  return closest
}

// Derive the world pose for preview and rendering. Save only the mount.
export function mountedLights(settings, plan, walls, items) {
  if (!settings.lights.some(light => wallLight(light.kind) || light.kind === "lamp")) return settings
  return { ...settings, lights: settings.lights.map(light => {
    if (wallLight(light.kind)) {
      const wall = walls[light.wall]
      const pose = wall && wallPose(light,wall,segment(wall,plan))
      return pose ? { ...light, ...pose } : { ...light, blocked:true }
    }
    if (light.kind !== "lamp") return light
    const item = items[light.item]
    const shade = item && itemParts(item).find(p => p.shape === "shade")
    if (!shade) return { ...light, blocked:true }
    const scale = itemScale(plan,item) * 500/Math.max(plan.imageWidth,plan.imageHeight)
    return { ...light, x:item.x, y:item.y, nx:-Math.sin(angleOf(item)), nz:Math.cos(angleOf(item)),
      bottom:shade.bottom*scale, diameter:shade.width*scale, height:shade.height*scale }
  }) }
}
