import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer as createHttpServer } from "node:http"
import process from "node:process"
import { createServer as createViteServer } from "vite"
import config from "../vite.config.js"

test("Vite preserves the website host when forwarding uploads and health checks", async t => {
  const upstream = createHttpServer((req, res) => {
    res.setHeader("Content-Type", "application/json")
    res.end(JSON.stringify({ host: req.headers.host, origin: req.headers.origin, route: req.url }))
  })
  upstream.listen(0, "127.0.0.1")
  t.after(() => upstream.close())
  await once(upstream, "listening")
  const previous = process.env.PORT
  t.after(() => {
    if (previous === undefined) delete process.env.PORT
    else process.env.PORT = previous
  })
  process.env.PORT = String(upstream.address().port)
  const { server: { proxy } } = config({ mode: "development" })
  const vite = await createViteServer({
    configFile: false,
    server: { proxy, host: "127.0.0.1", port: 0, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  t.after(() => vite.close())
  await vite.listen()
  const host = "127.0.0.1:" + vite.httpServer.address().port
  const origin = "http://" + host
  for (const [method, route] of [["POST", "/upload-floorplan"], ["GET", "/health"]]) {
    const result = await fetch(origin + route, { method, headers: { Origin: origin } })
    assert.deepEqual(await result.json(), { host, origin, route })
  }
})
