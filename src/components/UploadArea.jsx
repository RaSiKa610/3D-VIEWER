import { useRef, useState } from "react"
import { createUpload } from "./modelUpload"

function UploadArea({ onFileSelect }) {
  const inputRef = useRef()

  const [error, setError] = useState("")

  const handleFile = (file) => {
    if (!file) return
    try {
      onFileSelect(createUpload(file))
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    handleFile(file)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
  }

  return (
    <div
      className="upload-area"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onClick={() => inputRef.current.click()}
    >
      <input
        type="file"
        ref={inputRef}
        hidden
        accept=".glb,.obj"
        onChange={(e) => {
          handleFile(e.target.files[0])
          e.target.value = ""
        }}
      />
      <h2>Drag & Drop Your 3D Model</h2>
      <p>OBJ up to 256 MiB · GLB up to 30 MiB</p>
      {error && <p role="alert" style={{ color: "#fda4af" }}>{error}</p>}
    </div>
  )
}

export default UploadArea
