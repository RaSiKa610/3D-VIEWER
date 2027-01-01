import { wallOpenings } from "./wallOpenings.js"
import { openingOptions } from "./openingOptions.js"
import { windowRail } from "./openingParts.js"

const sides = [-1,1]
const brass = "#d8aa65", ivory = "#f5e6cd"
const part = (x,z,bottom,width,depth,height,color,shape = "solid",shade = 1,tilt = 0) =>
  ({ x,z,bottom,width,depth,height,color,shape,shade,tilt })
const pot = (w,h) => [
  part(0,0,0,w*0.78,w*0.78,1,brass,"disc"),
  part(0,0,1,w,w,h-2,null,"pot"),
  part(0,0,h-2,w,w,2,"accent","disc"),
  part(0,0,h-0.1,w-1,w-1,0.2,"#473325","disc"),
]

function foliage(tall) {
  const parts = pot(tall ? 18 : 15,tall ? 19 : 14)
  if (tall) parts.push(part(0,0,18,1.7,1.7,51,"#6c5538","leg"))
  const count = tall ? 16 : 12
  for (let i=0;i<count;i++) {
    const angle = i*2.4, x = Math.cos(angle), z = Math.sin(angle)
    const r = tall ? 10-i*0.41 : 4.8-i*0.29
    const h = tall ? 17 : 18+i*1.65
    const bottom = tall ? 24+i*2.3 : 13
    if (tall) parts.push(part(x*r/2,z*r/2,bottom-4,0.75,0.75,12,"#495e39","leg",1,-x*r/12))
    parts.push(part(x*r,z*r,bottom,tall ? 9 : 4,tall ? 7 : 3,h,"accent","leaf",
      0.62+(i%5)*0.12,-x*(tall ? 0.88 : r*0.065)))
  }
  return parts
}

function picture(arches) {
  const w = arches ? 34 : 64, h = arches ? 45 : 38
  return [
    part(0,-0.85,0,w,1.3,h,"timber","grain"),
    part(0,-0.1,1.5,w-3,0.4,h-3,ivory),
    part(0,0.2,3,w-6,0.35,h-6,null),
    ...(arches ? [
      part(-4,0.48,16,15,0.18,15,"accent","medallion"),
      part(-4,0.48,3,15,0.18,21,"accent"),
      part(5,0.68,26,11,0.18,11,"#f6c365","medallion"),
      part(5,0.88,10,14,0.18,14,"#274d50","medallion"),
      part(5,0.88,3,14,0.18,14,"#274d50"),
      part(0,1.1,8,22,0.13,0.7,ivory),
    ] : [
      part(13,0.5,19,12,0.2,12,"accent","medallion"),
      part(-10,0.7,9,38,0.16,19,"#718990","peak"),
      part(8,0.9,9,42,0.16,14,"#446566","peak"),
      part(-14,1.1,9,30,0.16,10,"#264b50","peak"),
      part(0,1.15,3,58,0.2,6,"#547f83"),
      ...[0,1,2].map(i => part(13-i,1.35,7.5-i*1.6,10-i*3,0.14,0.55,"accent")),
    ]),
  ]
}

function drapes(width,height,open) {
  const span = (width-3)*(1-open*0.0075)/2
  const folds = 10, step = span/folds
  return [
    part(0,0,height-2,width,1.3,1.3,"accent","rod"),
    ...sides.flatMap(side => [
      part(side*(width/2-1.2),0,height-2.4,2.3,2.3,2.3,"accent","leaf"),
      ...Array.from({length:folds},(_,i) =>
        part(side*((width-3)/2-step*(i+0.5)),0,0,step*1.04,5.6,height-1.3,null,"pleat",i%2 ? 0.88 : 1)),
    ]),
  ]
}

const design = (label,width,depth,height,color,accent,parts,mount) =>
  ({ category:"decor",label,width,depth,height,color,accent,parts,mount })
export const decor = {
  curtains: design("Curtains",100,6,110,"#be7750",brass,drapes(100,110,76),"window"),
  landscapeArt: design("Landscape print",64,3,38,"#e4ad86","#ffda88",picture(false),"wall"),
  arches: design("Arch print",34,3,45,"#e4ccad","#b65735",picture(true),"wall"),
  mirror: design("Round mirror",44,3,44,"#ca934e",null,[
    part(0,-0.5,0,44,2,44,null,"medallion"),
    part(0,0.7,1.8,40.4,0.6,40.4,"#d4e8f4","silver"),
  ],"wall"),
  treePot: design("Indoor tree",40,30,76,"#e0c6a4","#508459",foliage(true)),
  snakePlant: design("Snake plant",18,16,50,"#c47851","#6c9957",foliage(false)),
  floorVase: design("Ceramic vase",28,20,56,"#719597","#e0b573",[
    part(0,0,0,11,11,3,brass,"disc"),
    part(0,0,1,19,19,23,null,"leaf"),
    part(0,0,19,7,7,10,null,"disc"),
    part(0,0,28,8,8,1.5,brass,"disc"),
    ...[-2,-1,0,1,2].flatMap(i => [
      part(i*2,0,28,0.5,0.5,18,"#8b7048","leg",1,-0.19*i),
      part(i*4,0,42-Math.abs(i)*2,3.5,3,14,"accent","leaf",1-i*0.08,-0.23*i),
    ]),
  ]),
}
export const mountedKind = kind => decor[kind]?.mount

export function decorOptions(kind, options = {}) {
  const design = decor[kind], extra = {}
  if (design.accent) extra.accent = options.accent ?? design.accent
  if (kind === "landscapeArt" || kind === "arches") extra.timber = options.timber ?? "#936039"
  for (const value of Object.values(extra)) {
    if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error("Invalid decor color.")
  }
  if (design.mount === "window") extra.open = options.open ?? 76
  if (design.mount === "wall") extra.elevation = options.elevation ?? 65
  for (const n of [extra.open,extra.elevation]) {
    if (n !== undefined && (!Number.isInteger(n) || n < 0 || n > 100)) throw new Error("Invalid decor setting.")
  }
  return extra
}

export function decorParts(item) {
  const design = decor[item.kind]
  const { width,height } = item.fit ?? design
  const parts = item.kind === "curtains" ? drapes(width,height,item.open) : design.parts
  return parts.map(p => p.color === "accent" || p.color === "timber" ? { ...p,color:item[p.color] } : p)
}

function segment(plan,wall) {
  const dx = (wall.x2-wall.x1)*plan.imageWidth, dy = (wall.y2-wall.y1)*plan.imageHeight
  const length = Math.hypot(dx,dy)
  return { length, u:dx/length, v:dy/length }
}

// Store the distance along the wall and its face. Recompute the pose and
// curtain dimensions from the current drawing on load and after wall edits.
export function fitDecor(item,plan,walls,anchor = item.anchor) {
  if (!anchor || !Number.isInteger(anchor.wall) || !walls[anchor.wall] ||
      ![1,-1].includes(anchor.side) || !Number.isFinite(anchor.t) || anchor.t < 0 || anchor.t > 1) return null
  const { wall:index,side } = anchor
  let t = anchor.t
  const wall = walls[index], design = decor[item.kind]
  const { length,u,v } = segment(plan,wall)
  if (!length) return null
  const size = Math.max(plan.imageWidth,plan.imageHeight)
  const unit = size*item.scale/100000
  const top = (wall.height ?? 0.08)*size/unit
  const openings = wallOpenings(wall)
  let { width,height } = design
  let lift, clearance = 0
  if (design.mount === "window") {
    const window = openings.find(o => o.kind === "window" && Math.abs(o.center-t) <= o.width/2+1e-6)
    if (!window) return null
    t = window.center
    const span = window.width*length/unit
    const options = openingOptions(window)
    // The sill projects 1.3 rail widths beyond the wall on both faces.
    clearance = 1.3*windowRail(span,top*(options.top-options.sill)/100,top*(100-options.top)/100)
    width = Math.min(span+Math.min(17,span*0.24),2*Math.min(t,1-t)*length/unit-1)
    height = top*0.94
    lift = top*0.015
    if (width < 8 || height < 6) return null
  } else {
    if (Math.min(t,1-t)*length < width*unit/2 || height > top) return null
    lift = (top-height)*item.elevation/100
  }
  if (openings.some(o => !(design.mount === "window" && o.kind === "window" && o.center === t) &&
    (Math.abs(o.center-t)-o.width/2)*length < width*unit/2)) return null
  const offset = ((wall.thickness || 0.016)*size/2 + unit*(design.depth/2+clearance+0.15))*side
  const x = wall.x1+(u*t*length-v*offset)/plan.imageWidth
  const y = wall.y1+(v*t*length+u*offset)/plan.imageHeight
  const dx = unit*(Math.abs(u)*width+Math.abs(v)*design.depth)/2
  const dy = unit*(Math.abs(v)*width+Math.abs(u)*design.depth)/2
  if (Math.min(x,1-x)*plan.imageWidth < dx-1e-6 || Math.min(y,1-y)*plan.imageHeight < dy-1e-6) return null
  const angle = Math.atan2(v*side,u*side)
  return { ...item, x,y, rotation:(Math.round(angle*180/Math.PI)+360)%360,
    anchor:{ wall:index,side,t }, fit:{ angle,width,height,lift } }
}

export function placeDecor(item,point,plan,walls) {
  let nearest = Infinity, anchor
  walls.forEach((wall,index) => {
    const { length,u,v } = segment(plan,wall)
    if (!length) return
    const dx = (point.x-wall.x1)*plan.imageWidth, dy = (point.y-wall.y1)*plan.imageHeight
    const t = (dx*u+dy*v)/length, distance = dy*u-dx*v
    const gap = Math.abs(distance) - (wall.thickness || 0.016)*Math.max(plan.imageWidth,plan.imageHeight)/2
    if (t < 0 || t > 1 || gap > Math.max(plan.imageWidth,plan.imageHeight)*0.065 || gap >= nearest) return
    nearest = gap
    anchor = { wall:index,side:distance < 0 ? -1 : 1,t }
  })
  return anchor ? fitDecor(item,plan,walls,anchor) : null
}

export function refitDecor(floor,walls,plan,replace = false) {
  if (!floor.furniture.some(item => item.anchor)) return floor.furniture
  return floor.furniture.flatMap(item => {
    if (!item.anchor) return [item]
    if (replace) return []
    const index = item.anchor.wall
    const wall = walls.length < floor.walls.length ? walls.indexOf(floor.walls[index]) : index
    const anchor = { ...item.anchor,wall }
    if (item.kind === "curtains" && wall >= 0) {
      const previous = wallOpenings(floor.walls[index])
      const updated = wallOpenings(walls[wall])
      const slot = previous.findIndex(o => o.kind === "window" && o.center === anchor.t)
      if (previous.length === updated.length && updated[slot]?.kind === "window") anchor.t = updated[slot].center
    }
    const next = fitDecor(item,plan,walls,anchor)
    return next ? [next] : []
  })
}
