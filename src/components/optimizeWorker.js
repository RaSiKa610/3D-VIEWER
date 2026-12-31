export function optimizeInWorker(file, ratio, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const worker = new Worker(new URL("./optimize.worker.js", import.meta.url), { type: "module" })
    function finish(error, result) {
      worker.terminate()
      signal.removeEventListener("abort", cancel)
      if (error) reject(error)
      else resolve(result)
    }
    function cancel() { finish(signal.reason) }
    signal.addEventListener("abort", cancel)
    worker.onmessage = ({ data }) => finish(data.error && new Error(data.error), data)
    worker.onerror = () => finish(new Error("Could not start optimization. Try Standard GLB."))
    try {
      worker.postMessage({ file, ratio })
    } catch (error) {
      finish(error)
    }
  })
}
