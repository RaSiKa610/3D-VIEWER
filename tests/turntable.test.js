import test from "node:test"
import assert from "node:assert/strict"
import { Group, PerspectiveCamera, Plane, Vector3 } from "three"
import { makeOrtho } from "../src/components/viewPresets.js"
import { degreesPerSecond, fps, frameAt, renderTurn, turnCamera, turnFrames, withTurntable } from "../src/components/turntable.js"
import { encodeTurntable, webmFile } from "../src/components/turntableWebM.js"

test("speed and duration cover one seamless turn with frame-accurate timestamps", () => {
  for (const frames of [48, 101, 144, 480]) {
    for (const clockwise of [true, false]) {
      assert.equal(turnFrames(360 / degreesPerSecond(frames)), frames)
      const step = (clockwise ? -1 : 1) * 2 * Math.PI / frames
      let elapsed = 0
      for (let i = 0; i < frames; i++) {
        const { timestamp, duration, angle } = frameAt(i, frames, clockwise)
        assert.equal(timestamp, elapsed)
        assert.ok(Math.abs(angle - i * step) < 1e-12)
        assert.ok(Math.abs(angle) < 2 * Math.PI)
        elapsed += duration
      }
      assert.equal(elapsed, Math.round(frames * 1e6 / fps))
    }
  }
})

test("export fits the rotation without altering either viewer camera", () => {
  for (const source of [new PerspectiveCamera(60, 0.4, 0.01, 100), makeOrtho()]) {
    source.position.set(1, 2, 3)
    source.lookAt(0.8, 2, 2.9)
    const original = source.clone()
    const view = turnCamera(source, 1.5, 1280, 720)
    assert.ok(source.position.equals(original.position))
    assert.ok(source.projectionMatrix.equals(original.projectionMatrix))
    assert.ok(view.quaternion.equals(source.quaternion))
    view.updateMatrixWorld()
    for (let i = 0; i < 360; i++) {
      const p = new Vector3(1, 1, 0).applyAxisAngle(new Vector3(0, 1, 0), i * Math.PI / 180).project(view)
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1)
    }
  }
})

test("the model and cut rotate together and recover even if rendering fails", () => {
  const group = new Group()
  const plane = new Plane(new Vector3(1, 0, 0), 0.5)
  const original = plane.clone()
  const gl = { render() {
    assert.ok(plane.normal.distanceTo(new Vector3(0, 0, -1)) < 1e-10)
    assert.ok(plane.normal.distanceTo(original.normal.clone().applyQuaternion(group.quaternion)) < 1e-10)
    throw new Error("lost context")
  } }
  assert.throws(() => renderTurn({ group, plane, gl }, {}, Math.PI / 2), /lost context/)
  assert.ok(plane.equals(original))
  assert.equal(group.rotation.y, 0)
})

test("cancellation restores the display buffer after compositing the custom background", async () => {
  const calls = []
  const gl = {
    domElement: {}, getContext: () => ({ isContextLost: () => false }),
    setDrawingBufferSize(width, height, dpr) {
      calls.push([width, height, dpr])
      Object.assign(this.domElement, { width, height })
    },
    render() { calls.push("scene") },
  }
  const state = { gl, camera: new PerspectiveCamera(), scene: { environment: {} },
    size: { width: 500, height: 400 }, viewport: { dpr: 2 }, invalidate: () => calls.push("refresh") }
  const rig = { get: () => state, radius: 1, group: new Group() }
  const canvas = { width: 1280, height: 720, getContext: () => ({
    save() {}, restore() {}, fillRect() { calls.push(this.fillStyle) }, drawImage() { calls.push("composite") },
  }) }
  await assert.rejects(withTurntable(rig, canvas, { background: "solid", top: "#e5a901" }, draw => {
    draw(0.2)
    throw new Error("cancel")
  }), /cancel/)
  assert.deepEqual(calls, [[1280, 720, 1], "scene", "#e5a901", "composite", [500, 400, 2], "refresh"])
})

test("WebM metadata includes exact duration, VP8 and a seek point for each second", async () => {
  const chunks = Array.from({ length: 60 }, (_, i) => ({
    timestamp: frameAt(i, 60, true).timestamp, type: i % fps === 0 ? "key" : "delta",
    byteLength: 1, copyTo(bytes) { bytes[0] = i },
  }))
  const video = webmFile(1280, 720, chunks)
  assert.equal(video.type, "video/webm")
  const bytes = new Uint8Array(await video.arrayBuffer())
  const view = new DataView(bytes.buffer)
  assert.equal(view.getUint32(0), 0x1a45dfa3)
  assert.ok(new TextDecoder().decode(bytes).includes("V_VP8"))
  const find = id => bytes.findIndex((_, i) => i <= bytes.length - 4 && view.getUint32(i) === id)
  const segment = find(0x18538067) + 8
  const duration = bytes.findIndex((v, i) => v === 0x44 && bytes[i + 1] === 0x89)
  assert.equal(view.getFloat64(duration + 3), 2500)
  const offsets = []
  bytes.forEach((byte, i) => {
    if (byte === 0xf1 && bytes[i + 1] === 0x84) offsets.push(view.getUint32(i + 2))
  })
  assert.equal(offsets.length, 3)
  for (const offset of offsets) assert.equal(view.getUint32(segment + offset), 0x1f43b675)
  chunks[fps].type = "delta"
  assert.throws(() => webmFile(1280, 720, chunks), /keyframe/)
})

test("cancel closes the native encoder and releases every video frame", async t => {
  const original = { VideoEncoder: globalThis.VideoEncoder, VideoFrame: globalThis.VideoFrame }
  t.after(() => {
    for (const [name, value] of Object.entries(original)) {
      if (value) globalThis[name] = value
      else delete globalThis[name]
    }
  })
  let closed = 0, released = 0
  globalThis.VideoEncoder = class {
    static isConfigSupported() { return { supported: true } }
    configure() {}
    encode() {}
    close() { closed++ }
  }
  globalThis.VideoFrame = class { close() { released++ } }
  const controller = new AbortController()
  await assert.rejects(encodeTurntable({}, () => {}, { frames: 48, clockwise: true,
    signal: controller.signal, onProgress: () => controller.abort() }), { name: "AbortError" })
  assert.equal(released, 2)
  assert.equal(closed, 1)
})
