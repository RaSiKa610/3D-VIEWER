import { useEffect, useState } from "react"
import { useLoader } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import { OBJLoader } from "three-stdlib"
import UploadArea from "../components/UploadArea"
import Viewer from "../components/Viewer"
import NeuralBackground from "../components/NeuralBackground"

function ViewerPage() {
  const [upload, setUpload] = useState(null)

  useEffect(() => {
    if (!upload) return
    return () => {
      if (upload.format === "obj") useLoader.clear(OBJLoader, upload.url)
      else useGLTF.clear(upload.url)
      URL.revokeObjectURL(upload.url)
    }
  }, [upload])

  return (
    <>
      <NeuralBackground />
      {upload ? (
        <Viewer upload={upload} onReset={() => setUpload(null)} />
      ) : (
        <UploadArea onFileSelect={setUpload} />
      )}
    </>
  )
}

export default ViewerPage
