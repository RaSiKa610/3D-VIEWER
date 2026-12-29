import { useEffect, useState } from "react"
import { useLoader } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import { OBJLoader } from "three-stdlib"
import UploadArea from "../components/UploadArea"
import LargeObjUpload from "../components/LargeObjUpload"
import Viewer from "../components/Viewer"
import NeuralBackground from "../components/NeuralBackground"
import WebGLGuard from "../components/WebGLGuard"

function ViewerPage() {
  const [upload, setUpload] = useState(null)

  useEffect(() => {
    if (!upload?.url) return
    return () => {
      if (upload.format === "obj") useLoader.clear(OBJLoader, upload.url)
      else useGLTF.clear(upload.url)
      URL.revokeObjectURL(upload.url)
    }
  }, [upload])

  const ModelViewer = upload?.file ? LargeObjUpload : Viewer

  return (
    <>
      <NeuralBackground />
      <WebGLGuard onReset={upload ? () => setUpload(null) : undefined}>
        {upload ? (
          <ModelViewer upload={upload} onReset={() => setUpload(null)} />
        ) : (
          <UploadArea onFileSelect={setUpload} />
        )}
      </WebGLGuard>
    </>
  )
}

export default ViewerPage
