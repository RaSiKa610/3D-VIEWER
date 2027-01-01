// Kitchen dimensions are in 2 cm units before the plan scale is applied.
// Parts share the furniture renderer. Fronts face local +Z.
const steel = "#b9c4c8", glass = "#1f2a32", brass = "#d7ac6a", shadow = "#363b3c"
const sides = [-1, 1]
const box = (x, z, bottom, width, depth, height, color, shape = "solid") =>
  ({ x, z, bottom, width, depth, height, color, shape, shade: 1 })
const round = (x, z, bottom, size, height, color) => box(x, z, bottom, size, size, height, color, "disc")
const pull = (x, z, y, width = 9) => box(x, z, y, width, 1, 0.8, brass, "metal")
const top = (width, depth = 30, x = 0, z = 0) => box(x, z, 43, width, depth, 2, null, "worktop")

function doors(width, z, y, height) {
  return sides.flatMap(s => [
    box(s * width / 4, z, y, width / 2 - 0.45, 1, height),
    box(s * 2, z + 1, y + (height > 35 ? height - 12 : 3), 0.8, 1, 8, brass, "metal"),
  ])
}
function base(w, d = 30) {
  return [
    box(0, -1, 0, w - 2, d - 4, 5, shadow),
    box(0, -1.25, 5, w - 0.15, d - 2.5, 38),
  ]
}

const sink = [
  ...base(40), ...doors(40, 13, 5.3, 37.4),
  // A recessed steel bowl with a drain and three-piece tap.
  top(7, 30, -16.5), top(7, 30, 16.5), top(26, 7, 0, -11.5), top(26, 5, 0, 12.5),
  box(0, 1, 43, 26, 18, 0.2, "#87969a"),
  ...sides.flatMap(s => [box(s * 12.7, 1, 43, 0.6, 18, 2.2, steel), box(0, 1 + 8.7 * s, 43, 26, 0.6, 2.2, steel)]),
  round(0, 1, 43.2, 3.3, 0.2, shadow), round(0, 1, 43.4, 2, 0.1, steel),
  round(0, -11, 45, 3.5, 1, steel), round(0, -11, 46, 1.7, 14, steel),
  box(0, -6, 59, 1.7, 11.6, 1.7, steel, "metal"), round(0, -1, 56, 1.7, 3.5, steel),
  box(2, -11, 48, 4, 1, 1, steel),
]

const cooker = [
  ...base(40), box(0, 13, 5, 39, 1, 37.5, steel), box(0, 13.6, 7, 36, 0.5, 28, glass),
  box(0, 13.9, 11, 30, 0.3, 18, "#354048"), box(0, 14.4, 32, 32, 1, 1.3, steel, "metal"),
  ...[-13,-8,8,13].map(x => round(x, 14, 37, 2, 3, shadow)),
  box(0, 13.6, 37, 9, 0.4, 4, glass), box(0, 13.85, 38.5, 4, 0.2, 0.7, "#80e8da"),
  top(40), box(0, 0, 45, 35, 25, 0.5, glass),
  ...sides.flatMap(i => sides.flatMap(j => {
    const r = i === j ? 10 : 8
    return [round(i*9, j*6, 45.5, r, 0.25, "#95a3a6"), round(i*9, j*6, 45.75, r-1, 0.25, glass)]
  })),
]

const fridge = [
  box(0, -1.5, 0, 40, 27, 94, "#545d63"),
  box(0, 12.8, 1, 39.6, 1.6, 26), pull(0, 14.2, 23, 24),
  ...sides.flatMap(s => [
    box(s * 10, 12.8, 27.6, 19.6, 1.6, 66),
    box(s * 2.1, 14.2, 39, 1, 1.3, 39, steel, "metal"),
  ]),
  box(-11, 13.7, 52, 10, 0.4, 17, glass), box(-11, 14, 65, 7, 0.4, 1, "#71c5dd"),
  box(-11, 14.3, 52, 10, 1.3, 1, steel),
]

const uppers = {
  none: [],
  cabinet: [box(0, -7, 72, 39.8, 16, 38), ...doors(40, 1.5, 72.2, 34.4)],
  microwave: [
    box(0, -7, 72, 39.8, 16, 38), ...doors(40, 1.5, 90.6, 19),
    box(0, -5, 72, 39, 20, 18, steel), box(-4, 5.2, 73, 28, 0.6, 16, glass),
    box(8, 6, 74, 1, 1, 14, steel), box(14, 5.2, 79, 6, 0.6, 9, glass),
    ...[12, 14, 16].map(x => box(x, 5.3, 75, 1, 1, 2, shadow)),
  ],
  hood: [box(0, -8, 80, 16, 14, 30, steel), box(0, -3, 77, 39, 24, 4, steel),
    box(0, -3, 76, 40, 24, 1, glass), ...sides.map(s => round(13*s, 4, 75.7, 3, 0.3, "#fff1bc"))],
}

export const worktops = {
  quartz: ["Quartz", "#f3ecdf"], slate: ["Slate", "#44494d"], oak: ["Oak", "#c49460"],
}
export const upperLabels = { none: "None", cabinet: "Wall cabinet", microwave: "Microwave & cabinet", hood: "Extractor hood" }
const options = ["none", "cabinet", "microwave"]
function moduleDesign(label, parts, width = 40, depth = 30, upper = ["none"], color = "#538076") {
  const height = Math.max(...parts.map(p => p.bottom + p.height))
  return { label, parts, width, depth, height, upper, color, kitchen: true }
}
export const kitchen = {
  counter: moduleDesign("Base cabinet", [...base(40), ...doors(40, 13, 5.3, 37.4), top(40)], 40, 30, options),
  drawers: moduleDesign("Drawers", [...base(40), ...[5.2, 18, 30.8].flatMap(y =>
    [box(0, 13, y, 39.6, 1, 12.1), pull(0, 14, y + 9)]), top(40)], 40, 30, options),
  sink: moduleDesign("Sink & tap", sink, 40, 30, ["none", "cabinet"]),
  stove: moduleDesign("Stove & oven", cooker, 40, 30, ["none", "hood"]),
  fridge: moduleDesign("Refrigerator", fridge, 40, 30, ["none"], "#909da5"),
  corner: moduleDesign("Corner block", [...base(30), top(30)], 30),
  island: moduleDesign("Island", [...base(90, 45), ...sides.flatMap(s => doors(44, 20.5, 5.3, 37.4)
    .map(p => ({ ...p, x: p.x + s * 22 }))), top(90, 45)], 90, 45),
}

export function kitchenOptions(design, { upper = "none", worktop = "quartz", finish = "matte", span = 100 }) {
  if (!design.upper.includes(upper) || typeof worktop !== "string" || !Object.hasOwn(worktops, worktop) ||
    !["matte", "wood"].includes(finish) || !Number.isInteger(span) || span < 60 || span > 160) {
    throw new Error("Invalid kitchen module.")
  }
  return { upper, worktop, finish, span }
}

export function moduleParts(item) {
  const design = kitchen[item.kind]
  const topKind = item.worktop ?? "quartz"
  return [...design.parts, ...uppers[item.upper ?? "none"]].map(p => {
    const slab = p.shape === "worktop"
    const grain = slab ? topKind === "oak" : !p.color && item.finish === "wood"
    const factor = (item.span ?? 100) / 100
    return { ...p, x: p.x * factor, width: p.width * factor,
      shape: grain ? "grain" : slab ? "solid" : p.shape,
      color: slab ? worktops[topKind][1] : p.color ?? item.color }
  })
}
