const { execFileSync } = require("node:child_process")
const path = require("node:path")

const processing = path.join(__dirname, "processing")

function readConfig(env) {
  const port = Number(env.PORT || 5000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.")
  }
  const origins = new Set()
  for (const value of (env.ALLOWED_ORIGINS || "").split(",")) {
    const origin = value.trim().replace(/\/$/, "")
    if (!origin) continue
    if (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin) {
      throw new Error("ALLOWED_ORIGINS must contain only HTTP or HTTPS origins without paths.")
    }
    origins.add(origin)
  }
  return { port, host: env.HOST || "0.0.0.0", origins }
}

// Resolve one working interpreter before accepting uploads or reporting ready.
function findPython(configured = process.env.PYTHON) {
  const candidates = configured ? [configured]
    : process.platform === "win32" ? ["python", "python3"] : ["python3", "python"]
  for (const command of candidates) {
    try {
      execFileSync(command, ["-c", "import floorplan_to_json"], {
        cwd: processing, timeout: 15000, stdio: "ignore", windowsHide: true,
      })
      return command
    } catch {
      // Another interpreter on PATH may have the required dependencies.
    }
  }
  throw new Error("Cannot load the floor plan extractor. Install backend/requirements.txt and set PYTHON to the interpreter path.")
}

module.exports = { readConfig, findPython, processing }
