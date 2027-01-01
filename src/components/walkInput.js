const movement = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"])

// Keyboard and touch share a single loop, scheduled only while moving.
export function walkInput(world, canvas, refresh, toggleDoor) {
  const held = new Set(), touches = new Map()
  let frame = 0, last = 0, drag
  const down = code => held.has(code) || [...touches.values()].includes(code)
  function tick(now) {
    frame = 0
    const dt = Math.min(0.08, Math.max(0, (now - last) / 1000))
    last = now
    const forward = (down("KeyW") || down("ArrowUp")) - (down("KeyS") || down("ArrowDown"))
    const right = down("KeyD") - down("KeyA")
    const turn = down("ArrowRight") - down("ArrowLeft")
    if (turn || forward || right) {
      world.player.heading += turn * dt * 2
      world.move(forward, right, dt)
      refresh()
      frame = requestAnimationFrame(tick)
    }
  }
  function start() {
    if (frame) return
    // Give even a tap shorter than one display frame a small first step.
    const now = performance.now()
    last = now - 16
    tick(now)
  }
  function press(event) {
    if (event.target.closest?.("dialog")) return
    if (event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return
    if (event.code === "KeyE") {
      if (!event.repeat) toggleDoor()
    } else if (movement.has(event.code)) {
      held.add(event.code)
      start()
    } else return
    event.preventDefault()
  }
  function release(event) {
    held.delete(event.code)
    if (held.size || touches.size) start()
  }
  function beginLook(event) {
    if (event.button !== 0 || drag) return
    canvas.setPointerCapture(event.pointerId)
    drag = event
  }
  function look(event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    const speed = 2.6 / Math.max(280, Math.min(canvas.clientWidth, canvas.clientHeight))
    const { player } = world
    player.heading += (event.clientX - drag.clientX) * speed
    player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - (event.clientY - drag.clientY) * speed))
    drag = event
    refresh()
  }
  function endLook(event) {
    if (event.pointerId === drag?.pointerId) drag = null
  }
  function reset() {
    held.clear()
    touches.clear()
    drag = null
    cancelAnimationFrame(frame)
    frame = 0
  }
  const events = [
    [window, "keydown", press], [window, "keyup", release], [window, "blur", reset],
    [document, "visibilitychange", reset], [canvas, "pointerdown", beginLook],
    [canvas, "pointermove", look], [canvas, "lostpointercapture", endLook],
    [canvas, "pointerup", endLook], [canvas, "pointercancel", endLook],
  ]
  for (const [target, name, handler] of events) target.addEventListener(name, handler)
  return {
    hold(id, code) {
      if (code) touches.set(id, code)
      else touches.delete(id)
      if (held.size || touches.size) start()
    },
    dispose() {
      reset()
      for (const [target, name, handler] of events) target.removeEventListener(name, handler)
    },
  }
}
