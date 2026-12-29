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
      {error && <p role="alert">{error}</p>}
      <h2>Drag & Drop Your 3D Model</h2>
      <p>Supported formats: GLB, OBJ</p>
    </div>
  )
}

export default UploadArea
