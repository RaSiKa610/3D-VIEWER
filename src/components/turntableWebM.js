import { fps, frameAt } from "./turntable.js"

// A single silent VP8 track. WebCodecs supplies compressed frames. Package
// them as WebM elements (ID, variable-length size, payload) without retaining
// uncompressed frames or loading a second video encoder.
function uint(value, bytes = 4) {
  const data = new DataView(new ArrayBuffer(4))
  data.setUint32(0, value)
  return new Uint8Array(data.buffer, 4 - bytes)
}

function element(id, ...parts) {
  const payload = new Blob(parts)
  if (payload.size >= 0x0fffffff) throw new Error("Video too large. Choose a shorter duration.")
  const size = payload.size < 127 ? uint(0x80 + payload.size, 1) : uint(0x10000000 + payload.size)
  return new Blob([uint(id, Math.ceil((32 - Math.clz32(id)) / 8)), size, payload])
}

const number = (id, value) => element(id, uint(value))
const track = uint(1, 1)

export function webmFile(width, height, chunks) {
  const header = element(0x1a45dfa3, number(0x4286, 1), number(0x42f7, 1), number(0x42f2, 4),
    number(0x42f3, 8), element(0x4282, "webm"), number(0x4287, 2), number(0x4285, 2))
  const duration = new DataView(new ArrayBuffer(8))
  duration.setFloat64(0, chunks.length * 1000 / fps)
  const info = element(0x1549a966, number(0x2ad7b1, 1e6), element(0x4489, duration),
    element(0x4d80, "Bluaxoon"), element(0x5741, "Bluaxoon"))
  const tracks = element(0x1654ae6b, element(0xae,
    element(0xd7, track), element(0x73c5, track), element(0x83, track),
    element(0x86, "V_VP8"), number(0x23e383, Math.round(1e9 / fps)),
    element(0xe0, number(0xb0, width), number(0xba, height))))

  // Each second starts with a keyframe and gets its own seek point.
  const clusters = []
  for (let i = 0; i < chunks.length; i += fps) {
    const start = Math.round(chunks[i].timestamp / 1000)
    if (chunks[i].type !== "key") throw new Error("Missing video keyframe. Please try again.")
    const blocks = chunks.slice(i, i + fps).map(chunk => {
      const bytes = new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes)
      const offset = Math.round(chunk.timestamp / 1000) - start
      return element(0xa3, new Uint8Array([0x81, offset >> 8, offset & 255, chunk.type === "key" ? 0x80 : 0]), bytes)
    })
    clusters.push(element(0x1f43b675, number(0xe7, start), ...blocks))
  }
  // CueClusterPosition is relative to the segment payload. Fixed-width
  // offsets let us put the index before the media without a second copy.
  function index(offset) {
    return element(0x1c53bb6b, ...clusters.map((cluster, i) => {
      const cue = element(0xbb, number(0xb3, i * 1000),
        element(0xb7, element(0xf7, track), number(0xf1, offset)))
      offset += cluster.size
      return cue
    }))
  }
  const cues = index(info.size + tracks.size + index(0).size)
  const segment = element(0x18538067, info, tracks, cues, ...clusters)
  return new Blob([header, segment], { type: "video/webm" })
}

export async function encodeTurntable(canvas, draw, { frames, clockwise, signal, onProgress }) {
  const { width, height } = canvas
  const config = { codec: "vp8", width, height, framerate: fps, bitrate: 4_000_000, latencyMode: "quality" }
  const unsupported = "This browser needs WebCodecs with VP8. Try Chrome or Edge over HTTPS or localhost."
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame || !(await VideoEncoder.isConfigSupported(config)).supported) {
    throw new Error(unsupported)
  }
  signal.throwIfAborted()
  const chunks = []
  let failure
  const encoder = new VideoEncoder({
    output: chunk => chunks.push(chunk),
    error: error => { failure = error },
  })
  try {
    encoder.configure(config)
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted()
      if (failure) throw failure
      const { angle, timestamp, duration } = frameAt(i, frames, clockwise)
      draw(angle)
      const frame = new VideoFrame(canvas, { timestamp, duration })
      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 })
      } finally {
        frame.close()
      }
      // Limit queued GPU surfaces and yield regularly for progress and cancel.
      if (encoder.encodeQueueSize >= 4) await encoder.flush()
      if (i % 2 === 1 || i === frames - 1) {
        onProgress(i + 1)
        await new Promise(resolve => setTimeout(resolve, 0))
      }
    }
    await encoder.flush()
    signal.throwIfAborted()
    if (failure) throw failure
    if (chunks.length !== frames) throw new Error("Incomplete video. Close other tabs and try again.")
    return webmFile(width, height, chunks)
  } finally {
    if (encoder.state !== "closed") encoder.close()
  }
}
