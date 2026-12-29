const express = require("express")
const multer = require("multer")
const cors = require("cors")
const { execFile } = require("node:child_process")
const path = require("node:path")

const app = express()
const script = path.join(__dirname, "processing", "floorplan_to_json.py")

app.use(cors())

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 0 },
})

function processPlan(buffer, done) {
  const interpreters = process.env.PYTHON
    ? [process.env.PYTHON]
    : process.platform === "win32" ? ["python", "python3"] : ["python3", "python"]
  function run() {
    const child = execFile(interpreters.shift(), [script], {
      timeout: 45000,
      // Allow for a base64 PNG up to 1800 x 1800 RGB plus the wall JSON.
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, OPENCV_IO_MAX_IMAGE_PIXELS: "24000000" },
    }, (error, stdout) => {
      if (error?.code === "ENOENT" && interpreters.length) return run()
      done(error, stdout)
    })
    // If Python exits early, execFile reports the failure through its callback.
    child.stdin.on("error", () => child.kill())
    child.stdin.end(buffer)
  }
  run()
}

app.get("/", (_req, res) => res.send("3D Viewer backend running 🚀"))

app.post("/upload-floorplan", (_req, res, next) => {
  res.set("Cache-Control", "private, no-store")
  next()
}, upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" })

  processPlan(req.file.buffer, (error, stdout) => {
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
      res.status(500).json({ error: "Processing failed. Check the Python and OpenCV installation." })
    }
  })
})

app.use((error, _req, res, next) => {
  if (!(error instanceof multer.MulterError)) return next(error)
  const tooLarge = error.code === "LIMIT_FILE_SIZE"
  res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "Use an image under 15 MB." : "Invalid upload." })
})

if (require.main === module) {
  app.listen(5000, () => console.log("Server running on port 5000"))
}

module.exports = app
