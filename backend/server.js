const express = require("express")
const multer = require("multer")
const cors = require("cors")
const { execFile } = require("node:child_process")
const fs = require("node:fs")
const path = require("node:path")
const { readConfig, findPython, processing } = require("./runtime")

const script = path.join(processing, "floorplan_to_json.py")

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 0 },
})

function processPlan(python, buffer, preview, done) {
  const child = execFile(python, preview ? [script] : [script, "--walls-only"], {
    timeout: 45000,
    windowsHide: true,
    // Allow for a base64 PNG up to 1800 x 1800 RGB plus the wall JSON.
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, OPENCV_IO_MAX_IMAGE_PIXELS: "24000000" },
  }, done)
  // If Python exits early, execFile reports the failure through its callback.
  child.stdin?.on("error", () => child.kill())
  child.stdin?.end(buffer)
}

function extractPlan(req, res) {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" })

  processPlan(req.app.locals.python, req.file.buffer, req.query.preview !== "0", (error, stdout) => {
    try {
      if (error) throw error
      const result = JSON.parse(stdout)
      if (result.error) return res.status(422).json({ error: result.error })
      const { walls, imageWidth, imageHeight, previewPng } = result
      res.json({
        message: "Processing successful",
        walls, imageWidth, imageHeight,
        previewPng,
      })
    } catch (err) {
      // execFile errors can include process output, including the drawing.
      console.error("Floor plan processing failed", err.code || err.name)
      if (err.killed) return res.status(504).json({ error: "Processing timed out. Try a smaller plan." })
      res.status(500).json({ error: "Floor plan processing failed. Please try again." })
    }
  })
}

function createApp({ origins = new Set(), webRoot, python = findPython() } = {}) {
  const app = express()
  app.disable("x-powered-by")
  app.locals.python = python
  app.use(["/upload-floorplan", "/health"], (req, res, next) => {
    res.set("Cache-Control", "private, no-store")
    const origin = req.get("Origin")
    if (!origin) return next()
    // A TLS-terminating proxy may forward the original Host over HTTP.
    const host = req.get("Host")
    if (origin === `https://${host}` || origin === `http://${host}`) return next()
    if (!origins.has(origin)) return res.status(403).json({ error: "Origin not allowed." })
    return cors({ origin, methods: ["GET", "POST"] })(req, res, next)
  })
  app.get("/health", (_req, res) => res.json({ status: "ok" }))
  app.post("/upload-floorplan", upload.single("image"), extractPlan)
  app.use((error, _req, res, next) => {
    if (!(error instanceof multer.MulterError)) return next(error)
    const tooLarge = error.code === "LIMIT_FILE_SIZE"
    res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "Use an image under 15 MB." : "Invalid upload." })
  })

  if (webRoot) {
    const index = path.join(webRoot, "index.html")
    if (!fs.existsSync(index)) throw new Error("Missing dist/index.html. Run npm run build first.")
    app.use(express.static(webRoot, { index: false }))
    // Direct visits to React routes need the app shell. Missing assets stay 404.
    app.get(["/", "/viewer", "/floor-upload", "/floor-view", "/about", "/contact", "/test"],
      (_req, res) => res.sendFile(index))
  } else {
    app.get("/", (_req, res) => res.send("3D Viewer backend running"))
  }
  return app
}

if (require.main === module) {
  const { port, host, origins } = readConfig(process.env)
  const webRoot = process.argv.includes("--web") ? path.join(__dirname, "..", "dist") : null
  const app = createApp({ origins, webRoot })
  app.listen(port, host, () => console.log(`3D Viewer listening on ${host}:${port}`))
}

module.exports = { createApp }
