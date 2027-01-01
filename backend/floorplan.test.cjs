const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const path = require("node:path")
const { once } = require("node:events")

async function legacyFiles() {
  try {
    return (await fs.readdir(path.join(__dirname, "uploads"))).sort()
  } catch (error) {
    if (error.code === "ENOENT") return null
    throw error
  }
}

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

test("upload through OpenCV to 3D preserves scale without storing drawings", async t => {
  const before = await legacyFiles()
  const app = require("./server.js").createApp()
  const { planGeometry } = await import("../src/components/planGeometry.js")
  const server = app.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const base = "http://127.0.0.1:" + server.address().port
  async function post(bytes, query = "") {
    const body = new FormData()
    body.set("image", new Blob([bytes]), "room.pgm")
    const response = await fetch(base + "/upload-floorplan" + query, { method: "POST", body })
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    return response
  }

  const response = await post(rectangle())
  const plan = await response.json()
  assert.equal(response.status, 200, plan.error)
  assert.equal("maskUrl" in plan, false)
  const preview = Buffer.from(plan.previewPng, "base64")
  assert.equal(preview.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  assert.equal(preview.readUInt32BE(16), 800)
  assert.equal(preview.readUInt32BE(20), 400)
  const compact = await post(rectangle(), "?preview=0")
  assert.equal(compact.status, 200)
  assert.deepEqual(await compact.json(), { message: plan.message, imageWidth: 800, imageHeight: 400, walls: plan.walls })
  assert.deepEqual(await legacyFiles(), before)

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

  const oversized = await post(Buffer.alloc(15 * 1024 * 1024 + 1))
  assert.equal(oversized.status, 413)
  assert.deepEqual(await legacyFiles(), before)
})
