import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useOutletContext } from "react-router-dom"
import { readFloorPlan } from "../components/floorEditing"
import { Bath, CookingPot, DraftingCompass, Upload, ScanLine, ShieldCheck, X } from "lucide-react"
import { blueprintError, detectBlueprint } from "../components/blueprintUpload"

function FloorPlanUpload() {
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()
  const { setPlan } = useOutletContext()
  const request = useRef(null)
  const input = useRef(null)
  const saved = useRef(null)
  const [dragging, setDragging] = useState(false)

  function choose(image) {
    if (!image || loading) return
    setFile(null)
    const problem = blueprintError(image)
    setError(problem)
    if (problem) return
    setFile(image)
  }

  useEffect(() => () => request.current?.abort(), [])

  const handleUpload = async () => {
    if (!file || loading) return

    setLoading(true)
    setError(null)

    const controller = new AbortController()
    request.current = controller
    try {
      const data = await detectBlueprint(file, controller.signal)
      if (controller.signal.aborted) return
      setPlan(data)
      navigate("/floor-view")
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <section className="import-page">
      <p className="eyebrow">Floor plans</p>
      <h1>Turn a plan into 3D</h1>
      <input type="file" hidden accept="image/png,image/jpeg" ref={input}
        onChange={event => { choose(event.target.files[0]); event.target.value = "" }}/>
      <button disabled={loading} className={"dropzone" + (dragging ? " dragging" : "")}
        onDragOver={event => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]) }}
        onClick={() => input.current.click()}>
        <DraftingCompass className="drop-icon"/>
        <strong>{file ? file.name : "Drop your blueprint here"}</strong>
        <span>{file ? "Click to replace image" : "PNG or JPEG · Up to 15 MiB and 24 megapixels"}</span>
        {!file && <span className="primary-btn"><Upload/>Choose image</span>}
      </button>
      {error && <p role="alert">{error}</p>}
      {file && <div className="floor-actions">
        <button className="primary-btn" onClick={handleUpload} disabled={loading}>
          <ScanLine/>{loading ? "Detecting walls…" : "Generate 3D model"}
        </button>
        <button className="icon-btn" aria-label="Remove image" disabled={loading}
          onClick={() => { setFile(null); setError(null) }}><X/></button>
      </div>}
      <div className="import-note"><span><ShieldCheck/>Processed on the server without saving your image.</span></div>
      <div className="import-note">For a building, start with the ground floor. Add more blueprints under Floors in the editor.</div>
      {!loading && <div className="floor-samples">
        <Link className="secondary-btn" to="/floor-view?sample=furnished"><DraftingCompass/>Try furnished plan</Link>
        <Link className="secondary-btn" to="/floor-view?sample=interiors">Bedroom & living room</Link>
        <Link className="secondary-btn" to="/floor-view?sample=evening">Evening lighting</Link>
        <Link className="secondary-btn" to="/floor-view?sample=decor">Interior decor</Link>
        <Link className="secondary-btn" to="/floor-view?sample=textures">Floor textures</Link>
        <Link className="secondary-btn" to="/floor-view?sample=wallpapers">Wallpapers</Link>
        <Link className="secondary-btn" to="/floor-view?sample=kitchen"><CookingPot/>Try kitchen</Link>
        <Link className="secondary-btn" to="/floor-view?sample=bathroom"><Bath/>Try bathroom</Link>
        <button className="secondary-btn" onClick={() => saved.current.click()}>Open saved plan</button>
        <input hidden type="file" accept=".json" ref={saved} onChange={async event => {
          const project = event.target.files[0]
          event.target.value = ""
          if (!project) return
          try {
            setPlan(await readFloorPlan(project))
            navigate("/floor-view")
          } catch (err) {
            setError(err.message)
          }
        }}/>
      </div>}
    </section>
  )
}

export default FloorPlanUpload
