import test from "node:test"
import assert from "node:assert/strict"
import { Mesh, Vector3 } from "three"
import { castShadows, defaultLighting, lightPosition, backdropStyle } from "../src/components/lighting.js"
import { screenshotCanvas } from "../src/components/annotations.js"

test("the light starts at the original location and rotates at a fixed distance", () => {
  const position = angle => new Vector3(...lightPosition(angle))
  assert.ok(position(defaultLighting.angle).distanceTo(new Vector3(5, 5, 5)) < 1e-10)
  assert.ok(position(0).distanceTo(position(360)) < 1e-10)
  for (const angle of [0, 90, 180, 270]) {
    assert.ok(Math.abs(position(angle).lengthSq() - 75) < 1e-10)
  }
})

test("disabling viewer shadows restores the original mesh flags", () => {
  const a = new Mesh(), b = new Mesh()
  b.castShadow = true
  const restore = castShadows([a, b])
  assert.ok(a.castShadow && b.castShadow)
  restore()
  assert.equal(a.castShadow, false)
  assert.equal(b.castShadow, true)
})

test("PNG backgrounds match the selected colors and render behind models and labels", () => {
  const calls = []
  const gradient = { addColorStop: (stop, color) => calls.push([stop, color]) }
  const context = {
    save() {}, restore() {}, scale() {},
    createLinearGradient: (...args) => { calls.push(args); return gradient },
    createRadialGradient: () => gradient,
    fillRect() { calls.push(this.fillStyle) },
    drawImage: image => calls.push(image),
  }
  const result = { getContext: () => context }
  const model = { width: 400, height: 200, ownerDocument: { createElement: () => result } }
  const overlay = {}
  const capture = background => screenshotCanvas(model, overlay, null, { ...defaultLighting, background })
  const { top, bottom } = defaultLighting
  assert.equal(capture("gradient"), result)
  assert.deepEqual(calls.splice(0), [[0, 0, 0, 200], [0, top], [1, bottom], gradient, model, overlay])
  assert.deepEqual(backdropStyle({ ...defaultLighting, background: "gradient" }),
    { background: `linear-gradient(${top}, ${bottom})` })
  capture("solid")
  assert.deepEqual(calls.splice(0), [top, model, overlay])
  capture("studio")
  assert.deepEqual(calls.splice(0), [[0, "#303134"], [1, "#131416"], gradient, model, overlay])
  capture("transparent")
  assert.deepEqual(calls.splice(0), [model, overlay])
  assert.equal(screenshotCanvas(model, null, null, { background: "transparent" }), model)
})
