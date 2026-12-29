const test = require("node:test")
const assert = require("node:assert/strict")
const { once } = require("node:events")
const fs = require("node:fs/promises")
const os = require("node:os")
const path = require("node:path")
const { createApp } = require("./server")
const { readConfig, findPython } = require("./runtime")

async function serve(t, options) {
  const server = createApp({ python: "unused", ...options }).listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  return "http://127.0.0.1:" + server.address().port
}

test("host settings support assigned ports and reject invalid configuration", () => {
  assert.deepEqual(readConfig({}), { host: "0.0.0.0", port: 5000, origins: new Set() })
  const config = readConfig({ HOST: "127.0.0.1", PORT: "8432" })
  assert.equal(config.port, 8432)
  assert.equal(config.host, "127.0.0.1")
  for (const PORT of ["0", "1.5", "65536", "abc"]) assert.throws(() => readConfig({ PORT }), /PORT/)
  for (const origin of ["*", "https://example.com/path", "null"]) {
    assert.throws(() => readConfig({ ALLOWED_ORIGINS: origin }), /ALLOWED_ORIGINS/)
  }
  assert.throws(() => findPython("missing-python-3d-viewer-test"), /PYTHON/)
})

test("production serves React routes, assets and API without exposing private files", async t => {
  const webRoot = await fs.mkdtemp(path.join(os.tmpdir(), "viewer-dist-"))
  t.after(() => fs.rm(webRoot, { recursive: true, force: true }))
  assert.throws(() => createApp({ python: "unused", webRoot }), /npm run build/)
  await fs.writeFile(path.join(webRoot, "index.html"), "<main>Viewer</main>")
  await fs.writeFile(path.join(webRoot, "app.js"), "sample")
  const base = await serve(t, { webRoot })
  for (const route of ["/", "/viewer", "/floor-upload", "/floor-view", "/about", "/contact"]) {
    const response = await fetch(base + route)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), "<main>Viewer</main>")
  }
  assert.equal(await (await fetch(base + "/app.js")).text(), "sample")
  for (const route of ["/.env", "/backend/server.js", "/uploads/old.png", "/assets/missing.js"]) {
    assert.equal((await fetch(base + route)).status, 404)
  }
  const health = await fetch(base + "/health")
  assert.deepEqual(await health.json(), { status: "ok" })
  const missing = await fetch(base + "/upload-floorplan", { method: "POST", headers: { Origin: base } })
  assert.equal(missing.status, 400)
  assert.equal((await missing.json()).error, "No file uploaded")
})

test("only configured external origins can send browser uploads", async t => {
  const origins = readConfig({ ALLOWED_ORIGINS: "https://viewer.example.com/, https://preview.example.com" }).origins
  const base = await serve(t, { origins })
  const url = base + "/upload-floorplan"
  for (const Origin of origins) {
    const preflight = await fetch(url, { method: "OPTIONS", headers: { Origin } })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get("access-control-allow-origin"), Origin)
    const response = await fetch(url, { method: "POST", headers: { Origin } })
    assert.equal(response.status, 400)
    assert.equal(response.headers.get("access-control-allow-origin"), Origin)
  }
  for (const Origin of ["null", "https://unlisted.example.com", "http://viewer.example.com"]) {
    const response = await fetch(url, { method: "POST", headers: { Origin } })
    assert.equal(response.status, 403)
    assert.equal(response.headers.get("access-control-allow-origin"), null)
  }
})
