export const videoLimit = 180
const byteLimit = 64 * 1024 * 1024
const fps = 24

export function videoSize(w, h) {
  if (!(w > 0 && h > 0)) throw new Error("Wait for the 3D scene to appear before recording.")
  const scale = Math.min(1, 1280 / Math.max(w, h))
  const even = n => Math.max(2, 2 * Math.floor(n * scale / 2))
  return { width: even(w), height: even(h) }
}

export function videoTime(seconds) {
  const digits = n => String(Math.floor(n)).padStart(2, "0")
  return digits(seconds / 60) + ":" + digits(seconds % 60)
}

function startEncoder(stream) {
  const types = ["video/mp4;codecs=avc1.42E01F", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
  for (const mimeType of types) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue
    try {
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000 })
      recorder.start(1000)
      return recorder
    } catch {
      // Codec support can depend on the device and available encoders.
    }
  }
  throw new Error("This browser has no available MP4 or WebM encoder.")
}

// Capture only the Three.js canvas, immediately after rendering while the
// WebGL drawing buffer is valid. Keep a fixed output size across resizes.
export function recordWalk(source, onStatus, onResult) {
  if (!source?.ready) throw new Error("Wait for the walkthrough to start, then try again.")
  const canvas = document.createElement("canvas")
  if (!globalThis.MediaRecorder || !canvas.captureStream) {
    throw new Error("Recording is unavailable in this browser. Try a recent Chrome or Edge browser.")
  }
  const { width, height } = videoSize(source.canvas.width, source.canvas.height)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Could not prepare the recording canvas.")
  const stream = canvas.captureStream(fps)
  const parts = []
  let recorder, interval, pending, closed = false, stopping = false
  let start, elapsed = 0, last = -Infinity, bytes = 0, note = ""
  const time = () => elapsed + (start == null ? 0 : performance.now() - start)
  function detach() {
    clearInterval(interval)
    clearTimeout(pending)
    if (source.recording === job) source.recording = null
    source.canvas.removeEventListener("webglcontextlost", lost)
  }
  function dispose() {
    if (closed) return
    closed = true
    detach()
    if (recorder) {
      recorder.ondataavailable = recorder.onerror = recorder.onstop = null
      if (recorder.state !== "inactive") recorder.stop()
    }
    for (const track of stream.getTracks()) track.stop()
    parts.length = 0
    canvas.width = canvas.height = 0
  }
  function fail() {
    if (closed) return
    dispose()
    onResult({ error: "Recording failed. Try a shorter clip or another browser." })
  }
  function finish() {
    if (closed) return
    const type = (parts[0]?.type || recorder.mimeType).split(";")[0]
    const blob = new Blob(parts, { type })
    const seconds = Math.min(videoLimit, time() / 1000)
    dispose()
    if (!blob.size || last === -Infinity) return onResult({ error: "No frames recorded. Try a longer clip." })
    onResult({ blob, seconds, width, height, note, extension: type === "video/mp4" ? "mp4" : "webm" })
  }
  function stop(reason = "") {
    if (closed || stopping) return
    stopping = true
    note = reason
    elapsed = time()
    start = null
    detach()
    onStatus({ finishing: true })
    if (recorder.state !== "inactive") recorder.stop()
  }
  function lost() {
    stop("Recording stopped because the graphics connection was lost.")
  }
  function update() {
    if (closed || stopping) return
    const seconds = time() / 1000
    if (seconds >= videoLimit || bytes >= byteLimit) return stop("Clip limit reached.")
    const paused = recorder.state === "paused"
    // A stationary view may have no render events. Refresh a single pixel
    // to timestamp the held frame without redrawing the entire scene.
    if (!paused && performance.now() - last > 200 && Number.isFinite(last)) {
      ctx.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1)
    }
    onStatus({ paused, seconds: Math.floor(seconds) })
  }
  function pause(value) {
    if (closed || stopping || recorder.state === "inactive" || value === (recorder.state === "paused")) return
    if (value) {
      recorder.pause()
      elapsed = time()
      start = null
    } else {
      recorder.resume()
      start = performance.now()
      source.draw()
    }
    update()
  }
  function present() {
    if (closed || stopping || recorder.state !== "recording") return
    const now = performance.now()
    // Cap GPU copies even on high-refresh displays. Schedule one last
    // draw if movement ends between samples.
    const remaining = 1000 / 30 - (now - last)
    if (remaining > 1) {
      if (!pending) pending = setTimeout(() => { pending = null; source.draw() }, remaining)
      return
    }
    const input = source.canvas
    if (!input.width || !input.height) return
    last = now
    const fit = Math.min(width / input.width, height / input.height)
    const w = input.width * fit, h = input.height * fit
    try {
      ctx.fillStyle = "#111315"
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(input, (width - w) / 2, (height - h) / 2, w, h)
      if (source.fade) {
        ctx.globalAlpha = source.fade
        ctx.fillRect(0, 0, width, height)
        ctx.globalAlpha = 1
      }
    } catch { fail() }
  }
  const job = { present, pause, stop, dispose }
  try {
    recorder = startEncoder(stream)
    recorder.ondataavailable = ({ data }) => {
      if (data.size) {
        parts.push(data)
        bytes += data.size
        if (bytes >= byteLimit) stop("Clip size limit reached.")
      }
    }
    recorder.onerror = fail
    recorder.onstop = finish
    start = performance.now()
    source.recording = job
    source.canvas.addEventListener("webglcontextlost", lost)
    interval = setInterval(update, 250)
    update()
    source.draw()
    return job
  } catch (error) {
    dispose()
    throw error
  }
}
