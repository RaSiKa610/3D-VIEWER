const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const path = require("node:path")
const { once } = require("node:events")
const app = require("./server.js")

// Plain PGM keeps the test independent of image fixture codecs.
function rectangle() {
  const pixels = Buffer.alloc(800 * 400, 255)
  for (let y = 37; y <= 363; y++) {
    for (let x = 77; x <= 723; x++) {
      if (x <= 83 || x >= 717 || y <= 43 || y >= 357) pixels[y * 800 + x] = 0
    }
  }
  return Buffer.concat([Buffer.from("P5\n800 400\n255\n"), pixels])
}

test("upload through OpenCV to 3D preserves scale and reports invalid input", async t => {
  const { planGeometry } = await import("../src/components/planGeometry.js")
  const server = app.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const base = "http://127.0.0.1:" + server.address().port
  async function post(bytes) {
    const body = new FormData()
    body.set("image", new Blob([bytes]), "room.pgm")
    return fetch(base + "/upload-floorplan", { method: "POST", body })
  }

  const response = await post(rectangle())
  const plan = await response.json()
  assert.equal(response.status, 200, JSON.stringify(plan))
  t.after(() => fs.unlink(path.join(__dirname, "uploads", path.basename(plan.maskUrl))))
  const preview = await fetch(base + plan.maskUrl)
  assert.equal(preview.status, 200)
  assert.equal(preview.headers.get("content-type"), "image/png")
  await preview.arrayBuffer()

  const { width, depth, boxes } = planGeometry(plan.walls, plan.imageWidth, plan.imageHeight)
  assert.equal(width / depth, 2)
  assert.equal(boxes.length, 4)
  const horizontal = boxes.filter(box => box.angle === 0)
  const vertical = boxes.filter(box => box.angle !== 0)
  const roomWidth = Math.abs(vertical[0].x - vertical[1].x)
  const roomDepth = Math.abs(horizontal[0].z - horizontal[1].z)
  assert.equal(roomWidth / roomDepth, 2)
  assert.ok(boxes.every(box => Math.abs(box.thickness - 7 * 500 / 800) < 1e-6))

  const bad = await post(Buffer.from("unreadable"))
  assert.equal(bad.status, 422)
  assert.match((await bad.json()).error, /image/)
})
