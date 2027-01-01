import { paint, preset, roomAt } from "./planFinishes.js"

// Local +Z faces the user. Dimensions share the kitchen's 2 cm design unit.
const ceramic = "#fcfaf3", dark = "#243238", mirror = "#a2c6d1"
const sides = [-1, 1]
const part = (x, z, bottom, width, depth, height, color, shape = "solid", shade = 1) =>
  ({ x, z, bottom, width, depth, height, shape, color, shade })
const trim = (x,z,y,w,d,h) => part(x,z,y,w,d,h,"hardware","metal")
const pipe = (x,z,y,d,h) => part(x,z,y,d,d,h,"hardware","disc")
const bowl = (x,z,y,w,d,h,color) => part(x,z,y,w,d,h,color,"basin")
function tap(x,z,y) {
  return [pipe(x,z,y,2.6,1), pipe(x,z,y+1,1.5,11), trim(x,z+3.6,y+10.5,1.5,8.6,1.5),
    pipe(x,z+7,y+8.5,1.5,2.5), trim(x+1.7,z,y+4,4,0.7,1)]
}
function fixture(label,width,depth,color,parts) {
  return { label, width, depth, color, parts, bathroom: true, height: Math.max(...parts.map(p => p.bottom+p.height)) }
}

export const bathroom = {
  vanity: fixture("Vanity & mirror", 60, 28, "#ad7851", [
    part(0,-1,0,54,23,6,dark),
    part(0,-1.5,6,59,25,32,null,"grain"),
    ...sides.flatMap(s => [part(14.7*s,11.8,6.4,29,1,31,null,"grain",0.87), trim(14.7*s,12.8,30,14,1,0.8)]),
    part(0,0,38,60,28,2,ceramic),
    bowl(0,3,40,34,19,6,ceramic), pipe(0,3,41.6,2.4,0.35), ...tap(0,-10,40),
    trim(0,-13,53,52,2,46), part(0,-11.8,54,50,0.5,44,mirror),
    ...sides.map(s => part(23*s,-11.4,56,0.8,0.35,40,"#fff4d3")),
  ]),
  toilet: fixture("Toilet", 21, 36, "#f4f4ef", [
    part(0,2,0,14,23,14,null,"disc"), part(0,-10,0,14,14,20,null,"metal"),
    bowl(0,5,10,20,26,10), part(0,5,12.9,11,15,0.3,"#a1c3ce","disc"),
    part(0,5,20,21,26,1.7,ceramic,"seat"),
    part(0,-12.6,18,20,10,22,null,"metal"), part(0,-12.6,40,21,10.8,1.5,null,"metal"),
    pipe(0,-12,41.5,3,0.4),
  ]),
  shower: fixture("Glass shower", 48, 48, "#689690", [
    part(0,0,0,48,48,2.3,ceramic), part(0,0,2.3,45,45,0.3,"#dbdfdb"),
    trim(0,-15,2.6,22,3,0.2),
    part(0,-23,2,48,2,108,"#becac6"),
    ...Array.from({length: 6}, (_,i) => part(0,-21.9,2.5+18*i,47.6,0.4,17.6)),
    pipe(0,-20,48,1.2,56), trim(0,-13,103,1.2,15,1.2), pipe(0,-6,100,1.4,4),
    pipe(0,-6,99,12,1.3), trim(0,-20,49,15,3,2),
    ...sides.flatMap(s => [pipe(6*s,-20,49,3,3),trim(23*s,23,2,1,1,100),
      part(23*s,0,2.6,0.45,45,99,"#a4dfea","glass")]),
    trim(0,23,101,47,1,1), trim(0,23,2.3,47,1,1),
    part(11,23,3,23,0.45,98,"#a4dfea","glass"), trim(1,23,3,0.6,0.6,98),
    trim(4,23.5,43,0.8,1,15),
  ]),
  tub: fixture("Soaking tub", 84, 40, "#fff9ed", [
    bowl(0,1,0,84,38,29), pipe(-28,1,7.7,3,0.3), pipe(25,-18,0,2.6,1),
    pipe(25,-18,1,2,29), ...tap(25,-18,30),
  ]),
  towels: fixture("Towel stand", 36, 14, "#79ada4", [
    trim(0,0,0,33,2,1.2),
    ...sides.flatMap(s => [trim(s*16,0,0,3,14,1.5), trim(s*16,-3,1,1.3,1.3,47), trim(s*16,4,1,1.3,1.3,36)]),
    trim(0,-3,47,33,1.5,1.5), trim(0,4,36,33,1.5,1.5),
    part(0,-3,9,27,3.5,40,null,"pad"), part(0,4,10,21,3.6,28,ceramic,"pad"),
    ...[13,15].map(y => part(0,5.85,y,20,0.35,0.8)),
  ]),
  linen: fixture("Linen cabinet", 28, 23, "#ba9068", [
    part(0,-1,0,28,21,48,null,"grain"), part(0,10,1,27,1,46,null,"grain",0.88),
    trim(9,11,30,1,1,10), part(0,-11,48,28,1,49,null,"grain"),
    ...sides.map(s => part(s*13.5,0,48,1,22,49,null,"grain")),
    ...[48,64,80,96].map(y => part(0,0,y,28,22,1,null,"grain")),
    ...[49,65,81].flatMap(y => [part(0,1,y,22,17,5.5,ceramic,"pad"),part(0,1,y+5,22,17,5.5,"#86aaa5","pad")]),
  ]),
}

export const hardware = { chrome: "#b9c5c9", brass: "#dda752", black: "#252a2e" }

export function bathOptions({ metal = "chrome" }) {
  if (typeof metal !== "string" || !Object.hasOwn(hardware,metal)) throw new Error("Invalid fixture finish.")
  return { metal }
}

export function bathParts(item) {
  return bathroom[item.kind].parts.map(p => p.color === "hardware" ? { ...p, color: hardware[item.metal ?? "chrome"] } : p)
}

export const bathLayouts = {
  powder: { label: "Half bath", width: 105, depth: 36, pieces: [["vanity",30,14],["toilet",89,18]] },
  suite: { label: "Shower suite", width: 165, depth: 48, pieces: [["vanity",30,14],["toilet",89,18],["shower",141,24]] },
  soak: { label: "Bath suite", width: 152, depth: 84, pieces: [["vanity",30,14],["toilet",89,18],["tub",132,42,90]] },
}

export const bathStyles = {
  lagoon: { label: "Lagoon", floor: "tile", color: "#add1cd", wood: "#a67450", accent: "#377875", metal: "brass" },
  pearl: { label: "Pearl", floor: "marble", color: "#efebe2", wood: "#c6a37e", accent: "#879db3", metal: "chrome" },
  slate: { label: "Slate", floor: "terrazzo", color: "#737c83", wood: "#755443", accent: "#465257", metal: "black" },
}

export function styleBathroom(style, index, { furniture, surfaces, rooms, plan }) {
  const finish = { ...preset(style.floor), color: style.color, size: 60 }
  const edit = paint("room:" + index, finish, { surfaces, rooms, plan })
  if (!edit) return null
  return { ...edit, furniture: furniture.map(item => {
    if (!Object.hasOwn(bathroom,item.kind) ||
        roomAt(rooms, item.x * plan.imageWidth, item.y * plan.imageHeight) !== index) return item
    const color = ["vanity","linen"].includes(item.kind) ? style.wood :
      ["shower","towels"].includes(item.kind) ? style.accent : bathroom[item.kind].color
    return { ...item, color, metal: style.metal }
  }) }
}
