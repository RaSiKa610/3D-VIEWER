import { useEffect } from "react"
import { useLoader } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import { OBJLoader } from "three-stdlib"

export default function useUploadCleanup(upload) {
  useEffect(() => {
    if (!upload?.url) return
    return () => {
      if (upload.format === "obj") useLoader.clear(OBJLoader, upload.url)
      else useGLTF.clear(upload.url)
      URL.revokeObjectURL(upload.url)
    }
  }, [upload])
}
