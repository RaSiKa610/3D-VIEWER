import { roomAt } from "./planFinishes.js"

// One design unit is 2 cm before the drawing scale is applied.
// Colors marked "accent" and "timber" are resolved per instance.
const ivory = "#fff4e3", ink = "#22242b", gold = "#d8ab69"
const sides = [-1, 1]
const box = (x,z,bottom,width,depth,height,color,shape = "grain",shade = 1) =>
  ({ x,z,bottom,width,depth,height,color,shape,shade })
const soft = (x,z,y,w,d,h,color,shade) => box(x,z,y,w,d,h,color,"pad",shade)
const round = (x,z,y,d,h,color) => box(x,z,y,d,d,h,color,"disc")
const legs = (x,z,h) => sides.flatMap(i => sides.map(j => box(i*x,j*z,0,2.8,2.8,h,"timber","leg")))
const pull = (x,z,y,w = 9) => box(x,z,y,w,1,0.7,gold,"metal")
function design(category, label, color, parts) {
  const width = Math.max(...parts.map(p => Math.abs(p.x)*2+p.width))
  const depth = Math.max(...parts.map(p => Math.abs(p.z)*2+p.depth))
  const height = Math.max(...parts.map(p => p.height + p.bottom))
  return { category,label,color,width,depth,height,parts }
}
const bedroom = (...args) => design("bedroom",...args)
const living = (...args) => design("living",...args)

function bed(w, count) {
  const panel = w / (count * 4)
  return [
    ...legs(w/2-5,45,7), box(0,0,5,w-1,103,8,"timber"),
    soft(0,-50,6,w,6,51,null,0.65),
    ...Array.from({length: count*4}, (_,i) =>
      soft(-w/2+(i+0.5)*panel,-47,15,panel-0.4,5,42)),
    soft(0,3,13,w-2,97,12,ivory),
    soft(0,15,19,w,76,10), soft(0,-17,26,w,12,5,ivory),
    ...Array.from({length: count}, (_,i) => {
      const x = (i-(count-1)/2)*w/count
      return [box(x,-35,24,36,19,9,ivory,"cushion"), box(x,-26,28,27,10,12,"accent","back")]
    }).flat(),
    soft(0,37,28,w,21,3.5,"accent"),
    ...[30,32,42,44].map(z => soft(0,z,31.4,w-4,0.7,0.4,ivory)),
  ]
}
function lamp(y,h,d) {
  return [round(0,0,y,d*0.68,1.5,"timber"), round(0,0,y+1.5,1.3,h,gold),
    box(0,0,y+h,d,d,d*0.74,"accent","shade"), round(0,0,y+h+d*0.74,1.8,1,gold)]
}
function seat(count) {
  const w = 32*count + 16
  return [
    ...legs(w/2-5,18,7), box(0,0,5,w-2,43,3,"timber"),
    soft(0,0,8,w,46,8,null,0.64), soft(0,-20,10,w,8,30,null,0.72),
    ...sides.map(s => soft(s*(w/2-4),1,11,8,44,21)),
    ...Array.from({length:count},(_,i) => {
      const x = 32*(i-(count-1)/2)
      return [box(x,4,15,31.8,37,8,null,"cushion"), box(x,-13,20,31.7,12,23,null,"back",1.08),
        ...sides.map(s => round(x+s*6,-7.4,31,1.4,1.4,"accent"))]
    }).flat(),
    ...(count === 1 ? [1] : sides).map(s => box(s*(w/2-16),-1,21,17,8,16,"accent","back")),
  ]
}
const books = ["#bf6240",ivory,"#527d7c","#d9ab72","#364863"]
export const interiors = {
  queen: bedroom("Queen bed", "#71938d", bed(82,2)),
  single: bedroom("Single bed", "#8d9bb7", bed(49,1)),
  nightstand: bedroom("Bedside lamp & table", "#bb8c65", [
    ...legs(9,8,5), box(0,-0.5,4,24,20,21,"timber"),
    ...[5,15].flatMap(y => [box(0,10,y,23,1,9),pull(0,11,y+5)]),
    box(0,0,25,25,23,1.5,"timber"), ...lamp(26.5,13,14),
  ]),
  wardrobe: bedroom("Wardrobe", "#c4976d", [
    box(0,-1,0,74,26,4,"timber"), box(0,-1.5,4,78,28,105,"timber"),
    ...[-1,0,1].flatMap(i => [box(26*i,13,5,25.5,1.5,103),
      box(26*i,14,10,21,0.6,93,i === 0 ? "#adc4c8" : null,"solid",0.88),
      box(26*i+9,14.8,40,0.9,1.4,27,gold,"metal")]),
    box(0,0,109,78,31,2,"timber"),
  ]),
  dresser: bedroom("Dressing table", "#b68765", [
    ...legs(25,9,32), box(0,-1,28,55,21,10,"timber"),
    ...sides.flatMap(s => [box(13.6*s,10,28.5,26.5,1,9), pull(13.6*s,11,33)]),
    box(0,0,38,58,24,2,"timber"), box(0,-11,40,42,2,43,"timber","metal"),
    box(0,-9.8,42,38,0.6,39,"#bbd0d3","metal"),
    ...sides.map(s => box(20*s,-9.7,43,0.7,0.7,37,ivory,"solid")),
    round(-20,3,40,5,6,"accent"), round(-20,3,46,3,2,gold), round(-14,3,40,4,5,ivory),
  ]),
  bench: bedroom("Bed bench", "#ca815f", [
    ...legs(26,8,13), box(0,0,11,58,21,3,"timber"), soft(0,0,14,60,22,8),
    ...sides.map(s => soft(26*s,0,21,8,22,6,"accent")),
  ]),
  lounge: living("Three-seat sofa", "#468681", seat(3)),
  reading: living("Lounge chair", "#c07e55", seat(1)),
  ottoman: living("Ottoman", "#468681", [
    ...legs(12,12,7),box(0,0,5,31,31,3,"timber"),soft(0,0,8,32,32,8,null,0.65),
    box(0,0,15,32,32,8,null,"cushion"),
  ]),
  media: living("TV & console", "#af805b", [
    ...legs(42,8,6),box(0,-1,5,94,20,20,"timber"),box(0,0,25,96,22,2,"timber"),
    ...sides.flatMap(s => [box(s*32,9.7,6,29,1.4,18),pull(s*32,10.5,19,12),
      box(s*23,0,27,8,11,1,ink,"metal"),box(s*23,0,28,1.5,2,4,ink,"metal")]),
    box(0,9.2,7,32,0.5,15,ink,"solid"),box(0,10,14,30,1,1,"timber"),
    box(0,0,31,76,2,43,ink,"metal"),box(0,1.1,32,74,0.4,41,"#253a48","solid"),
    box(0,1.4,31.4,3,0.15,0.3,"accent","solid"),
  ]),
  bookshelf: living("Bookcase", "#b38b64", [
    box(0,-8,0,48,2,94,"timber"),
    ...sides.map(s => box(23*s,0,0,2,18,94)),
    ...[0,23,46,69,92].map(y => box(0,0,y,48,18,2)),
    ...[2,25,48,71].flatMap((y,i) => [
      ...books.map((tone,j) => box((i%2 ? -1 : 1)*(2.5+j*4.3),0,y,4,13,12+((i+j*3)%7),tone,"solid")),
      box(i%2 ? 11 : -11,0,y,17,14,9), box(i%2 ? 11 : -11,7.1,y+5,6,0.6,1.5,ink,"metal"),
    ]),
  ]),
  lowTable: living("Oval coffee table", "#aa7248", [
    ...sides.map(s => round(s*13,0,0,13,17,"timber")),
    box(0,0,16,56,32,3,null,"oval"),box(-10,0,19,14,11,1.5,"accent","solid"),
    box(-9,0,20.5,12,10,1,ivory,"solid"),round(12,0,19,7,5,ivory),round(12,0,24,4,3,ivory),
  ]),
  floorLamp: living("Floor lamp", "#edd5a6",lamp(0,65,21).map(p => p.color === "accent" ? {...p,color:null} : p)),
  rug: living("Woven rug", "#c06d4e", [
    box(0,0,0,118,82,0.55,null,"rug"),
    ...sides.flatMap(s => [box(53*s,0,0.55,2,80,0.1,"accent","rug"),
      box(49*s,0,0.55,0.7,80,0.1,ivory,"rug"),box(0,37*s,0.55,103,1.5,0.1,"accent","rug")]),
    ...[-2,-1,0,1,2].map(i => box(18*i,0,0.55,9,35-Math.abs(i)*9,0.1,"accent","rug")),
  ]),
}

export const bedroomSets = {
  restful: { label: "Queen suite", width: 142, depth: 136, pieces: [
    ["queen",71,53],["nightstand",12.5,12],["nightstand",129.5,12],["bench",71,125],
  ] },
  twins: { label: "Twin beds", width: 142, depth: 106, pieces: [
    ["single",24.5,53],["nightstand",71,12],["single",117.5,53],
  ] },
}
export const livingSets = {
  cinema: { label: "Movie night", width: 160, depth: 186, pieces: [
    ["rug",80,87],["media",80,11],["lounge",80,162,180],["lowTable",80,90],["floorLamp",148,164],
  ] },
  cornerSofa: { label: "Corner sofa", width: 163, depth: 114, pieces: [
    ["rug",72,71],["lounge",56,24],["ottoman",88,64],["lowTable",37,83],["reading",139,83,90],
  ] },
}

export const palettes = {
  coast: { label: "Coast", fabric: "#468681", accent: "#efb475", timber: "#b27e51" },
  clay: { label: "Clay", fabric: "#bd6f54", accent: "#ffe3be", timber: "#805039" },
  dusk: { label: "Dusk", fabric: "#425074", accent: "#bbabbc", timber: "#734d38" },
}
export function interiorOptions({ accent = "#f4c892", timber = "#94623e" }) {
  for (const color of [accent,timber]) {
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Invalid furniture finish.")
  }
  return { accent,timber }
}

export function interiorParts(item) {
  return interiors[item.kind].parts.map(p => p.color === "accent" || p.color === "timber"
    ? { ...p, color: item[p.color] } : p)
}

export function coordinateRoom(items, selected, rooms, plan, palette) {
  const locate = p => roomAt(rooms, p.x * plan.imageWidth, p.y * plan.imageHeight)
  const index = locate(selected)
  if (index < 0) return items
  return items.map(item => {
    if (!Object.hasOwn(interiors,item.kind) || locate(item) !== index) return item
    const { accent, timber, fabric } = palette
    const color = ["wardrobe","nightstand","dresser","media","bookshelf","lowTable"].includes(item.kind)
      ? timber : ["floorLamp","rug","reading","bench"].includes(item.kind) ? accent : fabric
    return { ...item, color, timber, accent: color === accent ? fabric : accent }
  })
}
