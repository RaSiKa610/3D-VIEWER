import { useState } from "react"
import useUploadCleanup from "../components/useUploadCleanup"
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

  useUploadCleanup(file)

  return (
    <WebGLGuard onReset={upload ? reset : undefined}>
      {upload?.file ? (
        <LargeObjUpload upload={upload} onReset={reset}>
          {ready => <Viewer upload={ready} onReset={reset}/>}
        </LargeObjUpload>
      ) : upload ? (
        <Viewer key={upload.sample} upload={upload} onReset={reset} />
      ) : (
        <UploadArea onFileSelect={setFile} />
      )}
    </WebGLGuard>
  )
}

export default ViewerPage
