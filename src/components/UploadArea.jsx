import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Box, Upload, ArrowUpRight, ShieldCheck } from "lucide-react"
import { createUpload } from "./modelUpload"
import { modelAccept, modelLimits } from "./modelFormats"

export default function UploadArea({ onFileSelect }) {
  const inputRef = useRef()
  const [error, setError] = useState("")
  const [dragging, setDragging] = useState(false)

  function choose(file) {
    if (!file) return
    try {
      onFileSelect(createUpload(file))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="import-page">
      <p className="eyebrow">Model viewer</p>
      <h1>Open a 3D model</h1>
      <input type="file" ref={inputRef} hidden accept={modelAccept}
        onChange={e => { choose(e.target.files[0]); e.target.value = "" }}/>
      <button className={"dropzone" + (dragging ? " dragging" : "")}
        onDragOver={event => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]) }}
        onClick={() => inputRef.current.click()}>
        <Box className="drop-icon"/>
        <strong>Drop your model here</strong>
        <span>{modelLimits}</span>
        <span className="primary-btn"><Upload/>Choose file</span>
      </button>
      {error && <p role="alert">{error}</p>}
      <div className="import-note">
        <span><ShieldCheck/>Your model stays on this device.</span>
        <Link to="/viewer?sample=studio">Try a sample <ArrowUpRight/></Link>
      </div>
    </section>
  )
}
