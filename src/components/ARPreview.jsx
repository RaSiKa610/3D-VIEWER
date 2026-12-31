import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Download, RotateCcw, RotateCw, Scan, Smartphone, X } from "lucide-react"
import { metersPerUnit, previewScale } from "./measurements"
import { hasSourceUnits, modelName } from "./modelFormats"

export default function ARPreview({ model, upload, edits, sourceUnit, disabled, onActive }) {
  const dialog = useRef(null)
  const overlay = useRef(null)
  const controls = useRef(null)
  const runtime = useRef(null)
  const [mode, setMode] = useState("")
  const [unit, setUnit] = useState("fit")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [hint, setHint] = useState("")
  const name = modelName(upload.name) + "-ar.usdz"
  const size = model?.stats.size || []
  const scale = model ? previewScale(size, unit) : 1
  const dimensions = size.map(value => Number((value * scale * 100).toPrecision(3))).join(" × ")

  useEffect(() => () => { if (file) URL.revokeObjectURL(file) }, [file])
  useEffect(() => () => { controls.current?.session.end().catch(() => {}) }, [])

  async function open() {
    setMode("")
    setError("")
    setUnit(hasSourceUnits(upload.format) && sourceUnit ? sourceUnit : "fit")
    dialog.current.showModal()
    if (document.createElement("a").relList.supports?.("ar")) {
      setMode("apple")
      return
    }
    try {
      if (window.isSecureContext && await navigator.xr?.isSessionSupported("immersive-ar")) {
        runtime.current = await import("./arSession")
        setMode("xr")
        return
      }
    } catch {
      // Some browsers block capability queries in embedded pages.
    }
    setMode("download")
  }

  async function prepare() {
    setBusy(true)
    setError("")
    try {
      const { quickLookFile } = await import("./arModel")
      const blob = await quickLookFile(model, edits, unit)
      if (dialog.current?.open) setFile(URL.createObjectURL(blob))
    } catch (err) {
      setError(err.message || "Could not prepare this model. Try a smaller file.")
    } finally {
      setBusy(false)
    }
  }

  async function launch() {
    setBusy(true)
    setError("")
    setHint("Scan a table or floor")
    try {
      // Request within the user gesture. The XR code is already loaded.
      const session = await navigator.xr.requestSession("immersive-ar", {
        requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"],
        domOverlay: { root: overlay.current },
      })
      if (!dialog.current) return await session.end()
      dialog.current.close()
      onActive(true)
      await runtime.current.runSession(session, { model, edits, unit, controls, hint: setHint, overlay: overlay.current })
    } catch (err) {
      if (!dialog.current) return
      if (!dialog.current.open) dialog.current.showModal()
      setError(err.name === "NotAllowedError" || err.name === "SecurityError"
        ? "AR permission was denied. Allow camera and AR access, then try again."
        : "Could not start AR. Check surface tracking support or try a smaller model.")
    } finally {
      onActive(false)
      setBusy(false)
    }
  }

  return (
    <>
      <button className="ar-start" disabled={disabled} onClick={open} aria-haspopup="dialog"><Scan/>AR preview</button>
      {createPortal(
        <dialog ref={dialog} className="project-dialog export-dialog ar-dialog" aria-labelledby="ar-title"
          onKeyDown={e => e.stopPropagation()} onCancel={e => { if (busy) e.preventDefault() }}
          onClose={() => setFile(null)}>
          <div className="project-heading">
            <h2 id="ar-title">AR preview</h2>
            <button className="icon-btn" aria-label="Close AR preview" disabled={busy} onClick={() => dialog.current.close()}><X/></button>
          </div>
          <strong><Smartphone/>{mode === "download" ? "Preview on a phone" : "View in your space"}</strong>
          {mode === "xr" ? <p>Allow camera access and point at a table or floor. Tap the orange ring to place the model. Tap again to move it.</p>
            : mode === "apple" ? <p>Prepare your model, then open it in Quick Look. Choose AR and point at a table or floor.</p>
            : mode === "download" ? <>
              <p>This browser can’t place models in AR. On iPhone or iPad, open the downloaded USDZ file in Quick Look.</p>
              <p>On Android, open the HTTPS site in a WebXR browser and load the model there. Localhost links only work on this computer.</p>
            </> : <p role="status">Checking AR support…</p>}
          <label className="light-select">Preview size
            <select disabled={busy} value={unit} onChange={e => { setUnit(e.target.value); setFile(null); setError("") }}>
              <option value="fit">Fit longest side to 50 cm</option>
              <option value="small">Fit longest side to 20 cm</option>
              {hasSourceUnits(upload.format) ? Object.keys(metersPerUnit).map(u => <option key={u} value={u}>{upload.format.toUpperCase()} unit · {u}</option>)
                : !upload.sample && <option value="m">File scale · meters</option>}
            </select>
          </label>
          <p>Approx. {dimensions} cm · Width × height × depth</p>
          <p className="ar-note">All parts, assembled with your material edits. Cuts and labels stay in the viewer. No model upload.</p>
          {error && <p role="alert">{error}</p>}
          <div className="project-actions">
            {mode === "xr" ? <button className="primary-btn" disabled={busy} onClick={launch}><Scan/>{busy ? "Starting…" : "Start AR"}</button>
              : !file ? <button className="primary-btn" disabled={busy || !mode} onClick={prepare}><Scan/>
                {busy ? "Preparing…" : mode === "apple" ? "Prepare AR" : "Prepare USDZ"}</button>
              : <>
                {mode === "apple" && <a className="primary-btn ar-quick" rel="ar" href={file} aria-label="View in AR">
                  <img alt="" width="18" height="18" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2'%3E%3Cpath d='M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10'/%3E%3C/svg%3E"/>
                </a>}
                <a className={mode === "apple" ? "secondary-btn" : "primary-btn"} href={file} download={name}><Download/>Download USDZ</a>
              </>}
          </div>
        </dialog>, document.body
      )}
      {createPortal(
        <div ref={overlay} className="ar-overlay">
          <p role="status">{hint}</p>
          <div>
            <button className="secondary-btn" aria-label="Rotate left" onClick={() => controls.current?.placement.rotateY(-Math.PI / 8)}><RotateCcw/></button>
            <button className="primary-btn" onClick={() => controls.current?.session.end()}>Exit AR</button>
            <button className="secondary-btn" aria-label="Rotate right" onClick={() => controls.current?.placement.rotateY(Math.PI / 8)}><RotateCw/></button>
          </div>
        </div>, document.body
      )}
    </>
  )
}
