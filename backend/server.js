const express = require("express")
const multer = require("multer")
const cors = require("cors")
const { execFile } = require("node:child_process")
const { randomUUID } = require("node:crypto")
const path = require("node:path")
const fs = require("node:fs")

const app = express()
const uploads = path.join(__dirname, "uploads")
const script = path.join(__dirname, "processing", "floorplan_to_json.py")
fs.mkdirSync(uploads, { recursive: true })

app.use(cors())
// Only expose generated previews. An original drawing is never a public asset.
app.get("/uploads/:file", (req, res) => {
  if (!/^[a-f0-9-]{36}_mask\.png$/.test(req.params.file)) return res.sendStatus(404)
  res.sendFile(req.params.file, { root: uploads })
})

const upload = multer({
  storage: multer.diskStorage({
    destination: uploads,
    filename: (_req, _file, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
})

function processPlan(file, done) {
  const interpreters = process.env.PYTHON
    ? [process.env.PYTHON]
    : process.platform === "win32" ? ["python", "python3"] : ["python3", "python"]
  function run() {
    execFile(interpreters.shift(), [script, file.path, file.filename], {
      timeout: 45000,
      env: { ...process.env, OPENCV_IO_MAX_IMAGE_PIXELS: "24000000" },
    }, (error, stdout) => {
      if (error?.code === "ENOENT" && interpreters.length) return run()
      done(error, stdout)
    })
  }
  run()
}

app.get("/", (_req, res) => res.send("3D Viewer backend running 🚀"))

app.post("/upload-floorplan", upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" })

  processPlan(req.file, (error, stdout) => {
    fs.unlink(req.file.path, err => {
      if (err) console.error("Failed to remove source image", err)
    })
    try {
      if (error) throw error
      const result = JSON.parse(stdout)
      if (result.error) return res.status(422).json({ error: result.error })
      const { walls, imageWidth, imageHeight, maskFile } = result
      res.json({
        message: "Processing successful",
        walls, imageWidth, imageHeight,
        maskUrl: `/uploads/${maskFile}`,
      })
    } catch (err) {
      console.error("Floor plan processing failed", err)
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
