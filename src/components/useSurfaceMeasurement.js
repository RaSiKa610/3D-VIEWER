import { useEffect, useMemo, useState } from "react"
import { surfaceLabel, surfaceMode, visibleMeshes } from "./measurements.js"

export default function useSurfaceMeasurement(model, parts, measure, units) {
  const [completed, setCompleted] = useState(null)
  const request = useMemo(() => {
    if (!model || !surfaceMode(measure?.mode)) return null
    const visible = visibleMeshes(model, parts)
    const mesh = visible.length > 1 && visible.includes(measure.mesh) ? measure.mesh : null
    return { model, mode: measure.mode, visible, mesh, meshes: mesh ? [mesh] : visible }
  }, [model, parts, measure])

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    const { signal } = controller
    async function calculate() {
      const { measureSurfaces } = await import("./solidMeasurements.js")
      const result = await measureSurfaces(request.model, request.meshes, request.mode, signal)
      if (!signal.aborted) setCompleted({ request, result })
    }
    calculate().catch(() => {
      if (!signal.aborted) setCompleted({ request, result: { error: true } })
    })
    return () => controller.abort()
  }, [request])

  if (!request) return null
  const { mode, mesh, visible } = request
  const result = completed?.request === request ? completed.result : null
  const scope = mesh ? model.labels.get(mesh) : visible.length === 1
    ? model.labels.get(visible[0]) : "All visible parts (" + visible.length + ")"
  const name = mode === "area" ? "Surface area" : "Volume"
  let warning = ""
  if (result && result.value == null) {
    warning = !result.error && mode === "volume" && result.invalid
      ? result.invalid + " needs a closed surface with consistent face directions."
      : "Could not measure this geometry. Try a different part."
  }
  const label = !result ? "Calculating…" : warning ? "Unavailable" : surfaceLabel(result.value, mode, units)
  return { name, label, scope, visible, mesh, warning, ready: !!result && !warning }
}
