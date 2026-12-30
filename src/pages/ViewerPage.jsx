import { useEffect, useState } from "react"
import { useLoader } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import { OBJLoader } from "three-stdlib"
import UploadArea from "../components/UploadArea"
import LargeObjUpload from "../components/LargeObjUpload"
import Viewer from "../components/Viewer"
import { useSearchParams } from "react-router-dom"
import WebGLGuard from "../components/WebGLGuard"

function ViewerPage() {
  const [params, setParams] = useSearchParams()
  const [file, setFile] = useState(null)
  const finish = params.get("finish")
  const upload = file || (params.get("sample") === "studio" ? {
    name: "Studio headphones",
    sample: /^([0-9a-f]{6})$/i.test(finish) ? "#" + finish : "#ff681c",
  } : null)

  function reset() {
    setFile(null)
    if (params.has("sample")) setParams({}, { replace: true })
  }

  useEffect(() => {
    if (!file?.url) return
    return () => {
      if (file.format === "obj") useLoader.clear(OBJLoader, file.url)
      else useGLTF.clear(file.url)
      URL.revokeObjectURL(file.url)
    }
  }, [file])

  const ModelViewer = upload?.file ? LargeObjUpload : Viewer

  return (
    <WebGLGuard onReset={upload ? reset : undefined}>
      {upload ? (
        <ModelViewer key={upload.sample} upload={upload} onReset={reset} />
      ) : (
        <UploadArea onFileSelect={setFile} />
      )}
    </WebGLGuard>
  )
}

export default ViewerPage
