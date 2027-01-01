import test from "node:test"
import assert from "node:assert/strict"
import { recordWalk, videoSize, videoTime, videoLimit } from "../src/components/walkVideo.js"

function setup(t, type = "video/mp4") {
  let now = 0, released = 0, recorder, result, status, pulse
  const copies = [], fills = []
  const track = { stop: () => released++ }
  const stream = { getTracks: () => [track] }
  const ctx = { drawImage: (...args) => copies.push(args), fillRect: (...args) => fills.push(args) }
  const canvas = {
    getContext: () => ctx,
    captureStream(fps) {
      assert.equal(fps, 24)
      return stream
    },
  }
  class Recorder {
    static isTypeSupported(mime) { return mime.startsWith(type) }
    constructor(input, { mimeType }) {
      assert.equal(input, stream)
      this.mimeType = mimeType
      recorder = this
      this.state = "inactive"
    }
    start() { this.state = "recording" }
    pause() { this.state = "paused" }
    resume() { this.state = "recording" }
    stop() { this.state = "inactive" }
    finish() {
      this.ondataavailable?.({ data: new Blob(["end"], { type: this.mimeType }) })
      this.onstop?.()
    }
  }
  const replacements = { document: { createElement: () => canvas }, MediaRecorder: Recorder,
    performance: { now: () => now }, setInterval: fn => { pulse = fn; return 1 }, clearInterval: () => { pulse = null } }
  for (const [key, value] of Object.entries(replacements)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const source = { ready: true, canvas: Object.assign(new EventTarget(), { width: 1920, height: 1080 }), draw() {} }
  return {
    source, copies, fills, canvas,
    start: () => recordWalk(source, s => { status = s }, r => { result = r }),
    advance(ms) { now += ms; pulse?.() },
    get recorder() { return recorder },
    get status() { return status },
    get result() { return result },
    checkCleanup() {
      assert.equal(released, 1)
      assert.equal(canvas.width, 0)
      assert.equal(pulse, null)
      assert.ok(!source.recording)
    },
  }
}

test("video dimensions preserve orientation, avoid upscaling and use even encoder sizes", () => {
  assert.deepEqual(videoSize(1920,1080), { width: 1280, height: 720 })
  assert.deepEqual(videoSize(1080,1920), { width: 720, height: 1280 })
  assert.deepEqual(videoSize(651,447), { width: 650, height: 446 })
  assert.throws(() => videoSize(0,0))
  assert.equal(videoTime(125.4), "02:05")
})

test("capture uses the scene, holds output size through resize and keeps tour fades", async t => {
  const s = setup(t)
  const job = s.start()
  s.source.fade = 0.4
  job.present()
  assert.equal(s.fills.length, 2)
  assert.deepEqual(s.copies[0], [s.source.canvas, 0, 0, 1280, 720])
  s.advance(100)
  s.source.canvas.width = 1080
  job.present()
  assert.deepEqual(s.copies.at(-1), [s.source.canvas, 280, 0, 720, 720])
  s.recorder.ondataavailable({ data: new Blob(["start"]) })
  job.stop()
  assert.ok(s.status.finishing)
  assert.equal(s.result, undefined)
  s.recorder.finish()
  assert.equal(s.result.extension, "mp4")
  assert.equal(s.result.blob.type, "video/mp4")
  assert.equal(await s.result.blob.text(), "startend")
  s.checkCleanup()
})

test("paused time and frames are excluded and a WebM-only browser gets a WebM file", t => {
  const s = setup(t, "video/webm")
  const job = s.start()
  job.present()
  s.advance(1200)
  job.pause(true)
  const count = s.copies.length
  s.advance(7000)
  job.present()
  assert.equal(s.copies.length, count)
  assert.equal(s.status.seconds, 1)
  job.pause(false)
  s.advance(800)
  job.stop()
  s.recorder.finish()
  assert.equal(s.result.seconds, 2)
  assert.equal(s.result.extension, "webm")
  s.checkCleanup()
})

test("a browser that advertises MP4 but rejects it at startup falls back to WebM", t => {
  const s = setup(t, "video/")
  const start = MediaRecorder.prototype.start
  MediaRecorder.prototype.start = function () {
    if (this.mimeType.startsWith("video/mp4")) throw new Error("Encoder unavailable")
    start.call(this)
  }
  const job = s.start()
  job.present()
  job.stop()
  s.recorder.finish()
  assert.equal(s.result.extension, "webm")
  s.checkCleanup()
})

test("the recording limit stops a clip and keeps it available for download", t => {
  const s = setup(t)
  s.start().present()
  s.advance(videoLimit * 1000)
  assert.equal(s.recorder.state, "inactive")
  s.recorder.finish()
  assert.match(s.result.note, /limit/)
  s.checkCleanup()
})

test("release the stream after an unsupported codec, errors or cancellation", async t => {
  await t.test("unsupported", t => {
    const s = setup(t, "unknown")
    assert.throws(s.start, /encoder/)
    s.checkCleanup()
  })
  await t.test("encoder error", t => {
    const s = setup(t)
    s.start()
    s.recorder.onerror()
    assert.ok(s.result.error)
    s.checkCleanup()
  })
  await t.test("unmount", t => {
    const s = setup(t)
    const job = s.start()
    job.dispose()
    job.dispose()
    s.recorder.finish()
    assert.equal(s.result, undefined)
    s.checkCleanup()
  })
  await t.test("context loss", t => {
    const s = setup(t)
    s.start().present()
    s.source.canvas.dispatchEvent(new Event("webglcontextlost"))
    s.recorder.finish()
    assert.match(s.result.note, /graphics/)
    s.checkCleanup()
  })
})
