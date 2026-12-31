import { useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Box, Download, X } from "lucide-react"
import { glbLimitMiB } from "./modelUpload"
import { metersPerUnit } from "./measurements"
import { hasSourceUnits, modelName } from "./modelFormats"

const MiB = 1024 * 1024

export default function ExportModel({ upload, model, edits, sourceUnit, disabled, filtered }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [size, setSize] = useState(0)
  const [unit, setUnit] = useState("m")
  const [compressed, setCompressed] = useState(false)
  const name = modelName(upload.name) + "-edited.glb"
  const scan = upload.geometry
  const rawSize = scan ? scan.positions.byteLength + scan.normals.byteLength + scan.indices.byteLength : 0
  const large = rawSize > glbLimitMiB * MiB

  function open() {
    setError("")
    setSize(0)
    setUnit(sourceUnit || "m")
    setCompressed(large)
    dialog.current.showModal()
  }

  async function download() {
    setBusy(true)
    setError("")
    setSize(0)
    try {
      const { exportModel } = await import("./modelExport")
      const blob = await exportModel(upload, model, edits, { unit, compressed })
      if (!dialog.current?.open) return
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setSize(blob.size)
    } catch (err) {
      setError(err.message || "Could not create this GLB. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button disabled={disabled} onClick={open} aria-haspopup="dialog"><Download/>Export GLB</button>
      {createPortal(
        <dialog ref={dialog} className="project-dialog export-dialog" aria-labelledby="export-title"
          onKeyDown={event => event.stopPropagation()} onCancel={e => { if (busy) e.preventDefault() }}>
          <div className="project-heading">
            <h2 id="export-title">Export 3D model</h2>
            <button className="icon-btn" disabled={busy} aria-label="Close export" onClick={() => dialog.current.close()}><X/></button>
          </div>
          <strong><Box/>{name}</strong>
          <p>Download the assembled model with your material and color edits. Cuts, wireframe, labels and measurements stay in the viewer.</p>
          {filtered && <p className="export-warning">All parts will be included, even those currently hidden.</p>}
          {upload.format === "fbx" && <p>The FBX exports as a static pose. Animation and rigging stay in the original file.</p>}
          {hasSourceUnits(upload.format) && (
            <>
              <label className="light-select">{upload.format.toUpperCase()} file unit
                <select value={unit} disabled={busy} onChange={e => { setUnit(e.target.value); setSize(0) }}>
                  {Object.keys(metersPerUnit).map(u => <option key={u}>{u}</option>)}
                </select>
              </label>
              <p>GLB uses meters. Choose the original file unit. Choosing m keeps the original numbers.</p>
            </>
          )}
          {scan && (
            <>
              <label className="light-select">Encoding
                <select value={compressed ? "compact" : "standard"} disabled={busy}
                  onChange={e => { setCompressed(e.target.value === "compact"); setSize(0); setError("") }}>
                  <option value="standard">Standard GLB</option>
                  <option value="compact">Compact GLB</option>
                </select>
              </label>
              {compressed ? <p>Lossless geometry compression. Requires a viewer with Meshopt support, like Bluaxoon.</p>
                : large && <p className="export-warning">About {(rawSize / MiB).toFixed(1)} MiB. Choose Compact to reduce the file size.</p>}
            </>
          )}
          <div className="project-actions">
            <button className="secondary-btn" disabled={busy} onClick={() => dialog.current.close()}>{size ? "Done" : "Cancel"}</button>
            <button className="primary-btn" disabled={busy} onClick={download}><Download/>{busy ? "Preparing…" : "Download GLB"}</button>
          </div>
          {error && <p role="alert">{error}</p>}
          {size > 0 && <p role="status">Download started · {size < MiB ? Math.ceil(size / 1024) + " KB" : (size / MiB).toFixed(1) + " MiB"}</p>}
          {(size || (!compressed && rawSize)) > glbLimitMiB * MiB &&
            <p className="export-warning">This file exceeds Bluaxoon’s {glbLimitMiB} MiB GLB import limit.</p>}
        </dialog>, document.body
      )}
    </>
  )
}
