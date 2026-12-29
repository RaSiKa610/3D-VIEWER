import test from "node:test"
import assert from "node:assert/strict"
import { canRender3D, watchGraphics } from "../src/components/webgl.js"

test("WebGL 1 alone, blocked contexts and lost contexts cannot start a 3D scene", () => {
  const probe = getContext => canRender3D(() => ({ getContext }))
  assert.equal(probe(name => name === "webgl" ? {} : null), false)
  assert.equal(probe(() => { throw new Error("Graphics disabled") }), false)
  assert.equal(probe(() => ({ isContextLost: () => true })), false)
})

test("retry probes again and releases the temporary WebGL 2 context", () => {
  let blocked = true
  let released = 0
  const createCanvas = () => ({
    getContext(name) {
      assert.equal(name, "webgl2")
      if (blocked) return null
      return {
        isContextLost: () => false,
        getExtension: ext => ext === "WEBGL_lose_context" && { loseContext: () => released++ },
      }
    },
  })
  assert.equal(canRender3D(createCanvas), false)
  blocked = false
  assert.equal(canRender3D(createCanvas), true)
  assert.equal(released, 1)
})

test("context failures are captured once and listeners are removed on unmount", () => {
  const host = new EventTarget()
  const failures = []
  const cleanup = watchGraphics(host, status => failures.push(status))
  host.dispatchEvent(new Event("webglcontextcreationerror"))
  host.dispatchEvent(new Event("webglcontextlost"))
  cleanup()
  host.dispatchEvent(new Event("webglcontextlost"))
  assert.deepEqual(failures, ["unavailable", "lost"])
})
