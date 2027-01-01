import { useRef, useState } from "react"
import { Download, FolderOpen } from "lucide-react"
import { catalog } from "./furniture"
import { importKitchen, readKitchens, saveKitchen } from "./kitchenPreset"

export default function KitchenPresets({ plan, walls, items, scale, onPlace }) {
  const input = useRef(null)
  const [error, setError] = useState("")
  const [choices, setChoices] = useState([])
  const [loading, setLoading] = useState(false)
  const count = items.filter(item => catalog[item.kind].kitchen).length

  function download() {
    setError("")
    const link = document.createElement("a")
    link.href = URL.createObjectURL(saveKitchen(plan, walls, items, scale))
    link.download = "Kitchen.bluaxoon.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }

  function choose(source) {
    try {
      onPlace(importKitchen(source, { plan, walls, items, scale }))
    } catch (err) {
      setError(err.message)
    }
  }

  async function load(event) {
    const field = event.target
    const file = field.files[0]
    field.value = ""
    if (!file) return
    setLoading(true)
    setError("")
    setChoices([])
    try {
      const sources = await readKitchens(file)
      if (input.current !== field) return
      if (sources.length === 1) choose(sources[0])
      else setChoices(sources)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return <div className="kitchen-presets">
    <button className="inspect-piece" onClick={() => input.current.click()} disabled={loading}>
      <FolderOpen/>{loading ? "Reading kitchen…" : "Import kitchen"}
    </button>
    <input ref={input} type="file" hidden accept=".json,application/json" onChange={load}/>
    {choices.length > 0 && <label>Choose a floor from the saved plan
      <select value="" onChange={event => choose(choices[Number(event.target.value)])}>
        <option value="" disabled>Select source floor</option>
        {choices.map(({ floor, furniture }, i) => <option key={floor} value={i}>Floor {floor} · {furniture.length} units</option>)}
      </select>
    </label>}
    <button onClick={download} disabled={!count}><Download/>Save kitchen preset</button>
    {error ? <p role="alert">{error}</p> : <p>{count
      ? "Saves all " + count + (count === 1 ? " kitchen unit" : " kitchen units") + " on this floor, including finishes."
      : "Import a kitchen preset or a saved plan. Only kitchen units will be added."}</p>}
  </div>
}
