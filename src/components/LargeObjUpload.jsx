import { useEffect, useState } from "react"
import LargeObjWorker from "./largeObj.worker.js?worker&inline"
import Viewer from "./Viewer"

export default function LargeObjUpload({ upload, onReset }) {
  const [result, setResult] = useState({ progress: 0 })

  useEffect(() => {
    let worker
    const cancel = new AbortController()
    // Some file previews disable workers. Chunked reads still work there.
    async function readLocally() {
      worker?.terminate()
      try {
        const { readLargeObj } = await import("./largeObj.js")
        const data = await readLargeObj(upload.file, progress => setResult({ progress }), cancel.signal)
        if (!cancel.signal.aborted) setResult(data)
      } catch (error) {
        if (!cancel.signal.aborted) setResult({ error: error.message })
      }
    }
    try {
      worker = new LargeObjWorker()
      worker.onmessage = ({ data }) => {
        setResult(data)
        if (data.positions || data.error) worker.terminate()
      }
      worker.onerror = readLocally
      worker.postMessage(upload.file)
    } catch {
      readLocally()
    }
    return () => {
      cancel.abort()
      worker?.terminate()
    }
  }, [upload])

  if (result.positions) {
    return <Viewer upload={{ name: upload.name, format: "obj", source: upload.file, geometry: result }} onReset={onReset} />
  }
  return (
    <section className="upload-area" style={{ cursor: "default" }}>
      <h2>{upload.name}</h2>
      {result.error ? <p role="alert">{result.error}</p> : (
        <>
          <progress value={result.progress} max="100" aria-label="Reading OBJ" />
          <p role="status">{result.progress < 95 ? `Reading OBJ… ${result.progress}%` : "Preparing mesh…"}</p>
        </>
      )}
      <button type="button" className="primary-btn" onClick={onReset}>
        {result.error ? "Choose another file" : "Cancel"}
      </button>
    </section>
  )
}
