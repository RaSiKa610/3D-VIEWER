import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Box, Download, Shrink, X } from "lucide-react"
import { glbLimitMiB } from "./modelUpload"
import { metersPerUnit } from "./measurements"
import { hasSourceUnits, modelName } from "./modelFormats"
import { optimizeInWorker } from "./optimizeWorker"

const MiB = 1024 * 1024
const sizeLabel = bytes => bytes < MiB ? Math.ceil(bytes / 1024) + " KB" : (bytes / MiB).toFixed(2) + " MiB"

function Savings({ result, simplify }) {
  const { file, originalSize, approximate, before, after, reason } = result
  const saved = Math.round((1 - file.size / originalSize) * 100)
  return (
    <div className="export-result" role="status">
      <strong>{saved > 0 ? (approximate ? "About " : "") + saved + "% smaller" : "Export ready"}</strong>
      <div><span>GLB size</span>{approximate && "≈ "}{sizeLabel(originalSize)} → {sizeLabel(file.size)}</div>
      {before != null && <div><span>Triangles</span>{before.toLocaleString()} → {after.toLocaleString()}</div>}
      {reason ? <p>{reason}</p> : simplify && after === before &&
        <p>No triangles could be removed within the detail limit.</p>}
    </div>
  )
}

export default function ExportModel({ upload, model, edits, sourceUnit, disabled, filtered }) {
  const dialog = useRef(null)
  const job = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState(null)
  const [unit, setUnit] = useState("m")
  const [mode, setMode] = useState("standard")
  const [ratio, setRatio] = useState(0.5)
  const scan = upload.geometry
  const rawSize = scan ? scan.positions.byteLength + scan.normals.byteLength + scan.indices.byteLength : 0
  const large = rawSize > glbLimitMiB * MiB
  const optimized = mode !== "standard"
  const simplify = mode === "simplify"
  const name = modelName(upload.name) + (optimized ? "-optimized.glb" : "-edited.glb")
  const size = result?.file.size

  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => {
    if (result?.url) return () => URL.revokeObjectURL(result.url)
  }, [result])

  function clear() {
    setError("")
    setResult(null)
  }

  function open() {
    clear()
    setUnit(sourceUnit || "m")
    setMode(large ? "compact" : "standard")
    setRatio(0.5)
    dialog.current.showModal()
  }

  function cancel() {
    if (job.current) job.current.abort()
    else dialog.current.close()
  }

  async function prepare() {
    if (job.current) return
    const controller = new AbortController()
    job.current = controller
    const { signal } = controller
    setBusy(true)
    clear()
    try {
      const { prepareExport } = await import("./modelExport")
      signal.throwIfAborted()
      const output = await prepareExport(upload, model, edits, { unit, compressed: optimized,
        ratio: simplify ? ratio : 1, optimize: optimizeInWorker, signal })
      if (signal.aborted || !dialog.current?.open) return
      const url = URL.createObjectURL(output.file)
      if (optimized) setResult({ ...output, url })
      else {
        const link = document.createElement("a")
        link.href = url
        link.download = name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
        setResult(output)
      }
    } catch (err) {
      if (!signal.aborted) setError(err.message || "Could not create this GLB. Try again.")
    } finally {
      job.current = null
      setBusy(false)
    }
  }

  return (
    <>
      <button disabled={disabled} onClick={open} aria-haspopup="dialog"><Download/>Export GLB</button>
      {createPortal(
        <dialog ref={dialog} className="project-dialog export-dialog" aria-labelledby="export-title"
          onKeyDown={event => event.stopPropagation()} onClose={clear}
          onCancel={e => { e.preventDefault(); cancel() }}>
          <div className="project-heading">
            <h2 id="export-title">Export 3D model</h2>
            <button className="icon-btn" aria-label={busy ? "Cancel export" : "Close export"} onClick={cancel}><X/></button>
          </div>
          <strong><Box/>{name}</strong>
          <p>Includes all assembled parts and material edits. Display effects, labels and measurements stay in the viewer.</p>
          {filtered && <p className="export-warning">Hidden parts are included.</p>}
          {upload.format === "fbx" && <p>FBX exports as a static pose without animation or rigging.</p>}
          {hasSourceUnits(upload.format) && (
            <label className="light-select">{upload.format.toUpperCase()} file unit
              <select value={unit} disabled={busy} onChange={e => { setUnit(e.target.value); clear() }}>
                {Object.keys(metersPerUnit).map(u => <option key={u}>{u}</option>)}
              </select>
            </label>
          )}
          <label className="light-select">Optimization
            <select value={mode} disabled={busy} onChange={e => { setMode(e.target.value); clear() }}>
              <option value="standard">Standard GLB</option>
              <option value="compact">Compact GLB</option>
              <option value="simplify" disabled={rawSize > 64 * MiB}>Simplify + compress</option>
            </select>
          </label>
          {optimized ? <p>{simplify ? "Reduces geometry on a copy. Fine details and measurements may change."
            : "Lossless geometry compression."} Compact files need Meshopt support, available in Bluaxoon.</p>
            : large && <p className="export-warning">About {sizeLabel(rawSize)}. Choose Compact to reduce the file size.</p>}
          {rawSize > 64 * MiB && <p>Triangle reduction is disabled for dense scans to limit memory use.</p>}
          {simplify && <>
            <label className="spread-control">
              <span>Keep triangles <b aria-hidden="true">{Math.round(ratio * 100)}%</b></span>
              <input type="range" min="10" max="90" step="5" disabled={busy} value={Math.round(ratio * 100)}
                aria-valuetext={Math.round(ratio * 100) + "%"} onChange={e => { setRatio(e.target.valueAsNumber / 100); clear() }}/>
            </label>
            <p>Target only. Borders, rigged parts and unsupported geometry are preserved.</p>
          </>}
          {result && (optimized ? <Savings result={result} simplify={simplify}/>
            : <p role="status">Download started · {sizeLabel(size)}</p>)}
          {error && <p role="alert">{error}</p>}
          {(size || (!optimized && rawSize)) > glbLimitMiB * MiB &&
            <p className="export-warning">This file exceeds Bluaxoon’s {glbLimitMiB} MiB GLB import limit.</p>}
          <div className="project-actions">
            <button className="secondary-btn" onClick={cancel}>{result ? "Done" : "Cancel"}</button>
            {result?.url ? <a className="primary-btn" download={name} href={result.url}><Download/>Download GLB</a>
              : <button className="primary-btn" disabled={busy} onClick={prepare}>
                {optimized ? <Shrink/> : <Download/>}{busy ? "Preparing…" : optimized ? "Optimize copy" : "Download GLB"}
              </button>}
          </div>
        </dialog>, document.body
      )}
    </>
  )
}
