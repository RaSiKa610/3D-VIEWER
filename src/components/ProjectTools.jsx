import { useRef, useState } from "react"
import { modelName } from "./modelFormats"
import { Download, FolderOpen, FileJson, X } from "lucide-react"

function download(blob, name) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = modelName(name) + ".bluaxoon.json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export default function ProjectTools({ upload, model, disabled, snapshot, onRestore }) {
  const dialog = useRef(null)
  const picker = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(null)

  async function processFile(file) {
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const { saveProject, loadProject } = await import("./projects")
      if (file) {
        const project = await loadProject(file, upload, model)
        setPending({ name: file.name, project })
      } else {
        const blob = await saveProject(upload, model, snapshot())
        download(blob, upload.name)
        setMessage("Download started · " + (blob.size / 1024).toFixed(1) + " KB")
      }
    } catch (err) {
      setError(err.message || "Could not open the project. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="project-toggle" aria-haspopup="dialog" disabled={disabled}
        onClick={() => dialog.current.showModal()}><FolderOpen/>Project</button>
      <dialog ref={dialog} className="project-dialog" aria-labelledby="project-title"
        onKeyDown={e => e.stopPropagation()} onCancel={e => { if (busy) e.preventDefault() }}
        onClose={() => { setPending(null); setError(""); setMessage("") }}>
        <div className="project-heading">
          <h2 id="project-title">{pending ? "Restore project?" : "Project files"}</h2>
          <button className="icon-btn" aria-label="Close project files" disabled={busy}
            onClick={() => dialog.current.close()}><X/></button>
        </div>
        {pending ? (
          <>
            <strong><FileJson/>{pending.name}</strong>
            <p>This will replace the current view and edits on {upload.name}. Save your current project first if you want to keep it.</p>
            <div className="project-actions">
              <button className="secondary-btn" onClick={() => setPending(null)}>Cancel</button>
              <button className="primary-btn" onClick={() => {
                onRestore(pending.project)
                dialog.current.close()
              }}>Restore</button>
            </div>
          </>
        ) : (
          <>
            <strong><FileJson/>{upload.name}</strong>
            <p>Save the camera, materials, labels, visible parts and active measurement in a small JSON file.</p>
            <p>Keep the original model. Open it again, then restore the JSON here. Both files stay on your device.</p>
            <div className="project-actions">
              <button className="primary-btn" disabled={busy} onClick={() => processFile()}>
                <Download/>Save project
              </button>
              <button className="secondary-btn" disabled={busy} onClick={() => picker.current.click()}>
                <FolderOpen/>Restore project
              </button>
              <input type="file" hidden ref={picker} accept=".json,application/json" aria-label="Project JSON"
                onChange={event => {
                  const file = event.target.files[0]
                  event.target.value = ""
                  if (file) processFile(file)
                }}/>
            </div>
            {error && <p role="alert">{error}</p>}
            {(busy || message) && <p role="status">{busy ? "Checking model…" : message}</p>}
          </>
        )}
      </dialog>
    </>
  )
}
