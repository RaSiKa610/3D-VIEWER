// Three.js requires WebGL 2. The browser may expose the API but block contexts.
export function canRender3D(createCanvas = () => document.createElement("canvas")) {
  try {
    const canvas = createCanvas()
    canvas.width = canvas.height = 1
    const gl = canvas.getContext("webgl2")
    if (!gl || gl.isContextLost()) return false
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    return true
  } catch {
    return false
  }
}

// Context events do not bubble. Capture them on the host so a replacement
// canvas (including React Three Fiber's canvas) is covered automatically.
export function watchGraphics(host, onFailure) {
  function handleError(event) {
    onFailure(event.type === "webglcontextlost" ? "lost" : "unavailable")
  }
  const options = { capture: true }
  host.addEventListener("webglcontextlost", handleError, options)
  host.addEventListener("webglcontextcreationerror", handleError, options)
  return () => {
    host.removeEventListener("webglcontextlost", handleError, options)
    host.removeEventListener("webglcontextcreationerror", handleError, options)
  }
}
