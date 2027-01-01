import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { RotateCw, Upload, X } from "lucide-react"
import { detectBlueprint } from "./blueprintUpload"
import { fitBlueprint, referenceFloor } from "./blueprintFit"
import BlueprintImage from "./BlueprintImage"
import DisplaySlider from "./DisplaySlider"

const reset = { mode: "walls", turn: 0, scale: 100, x: 0, y: 0 }

function Lines({ walls, w, h, color }) {
  return <path fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke"
    d={walls.map(p => "M" + p.x1 * w + " " + p.y1 * h + "L" + p.x2 * w + " " + p.y2 * h).join("")}/>
}

export default function BlueprintImport({ plan, levels, index, close, apply }) {
  const dialog = useRef(null), input = useRef(null), request = useRef(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [scan, setScan] = useState(null)
  const [settings, setSettings] = useState(reset)
  const [showImage, setShowImage] = useState(true)
  const { imageWidth: w, imageHeight: h } = plan
  const refIndex = referenceFloor(levels, index)
  const reference = levels[refIndex]?.walls ?? []
  const fit = scan && fitBlueprint(plan, scan, reference, settings)
  const target = levels[index]
  const replacing = target && (target.walls.length > 0 || target.outlines.length > 0 || target.surfaces.rooms.length > 0 || target.roomNames.length > 0)
  const patch = change => setSettings({ ...settings, ...change })

  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => {
      request.current?.abort()
      el.close()
    }
  }, [])

  async function read(file) {
    if (!file || loading) return
    const controller = new AbortController()
    request.current = controller
    setScan(null)
    setLoading(true)
    setError(null)
    setSettings(reset)
    try {
      const data = await detectBlueprint(file, controller.signal, false)
      if (!controller.signal.aborted) setScan(data)
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return createPortal(<dialog className="project-dialog blueprint-dialog" ref={dialog}
    aria-labelledby="blueprint-title" onCancel={close}>
    <div className="project-heading">
      <h2 id="blueprint-title">Blueprint for Floor {index + 1}</h2>
      <button className="icon-btn" aria-label="Close import" onClick={close}><X/></button>
    </div>
    <input hidden ref={input} type="file" accept="image/png,image/jpeg" onChange={e => {
      const file = e.target.files[0]
      e.target.value = ""
      read(file)
    }}/>
    {!scan && <>
      <p>Choose a PNG or JPEG up to 15 MiB and 24 megapixels. The server detects walls without saving the image.</p>
      {loading && <p role="status">Detecting walls…</p>}
      {error && <p role="alert">{error}</p>}
    </>}
    {fit && <>
      <div className="blueprint-legend">
        <span>{scan.walls.length} new walls</span>
        {reference.length > 0 && <span>{refIndex === index ? "Current walls" : "Floor " + (refIndex + 1)}</span>}
        <label><input type="checkbox" checked={showImage} onChange={e => setShowImage(e.target.checked)}/> Image</label>
      </div>
      <svg className="blueprint-preview" viewBox={"0 0 " + w + " " + h} aria-label="Wall alignment preview">
        <rect width={w} height={h} fill="#22262d"/>
        {showImage && <BlueprintImage blueprint={fit.blueprint} width={w} height={h}/>}
        <Lines walls={reference} w={w} h={h} color="#65d8ff"/>
        <Lines walls={fit.walls} w={w} h={h} color="#ff8545"/>
      </svg>
      <div className="blueprint-controls">
        {reference.length > 0 && <button aria-pressed={!!fit.match} onClick={() => setSettings({ ...reset, turn: settings.turn })}>
          Fit walls</button>}
        <button aria-pressed={!fit.match} onClick={() => setSettings({ ...reset, turn: settings.turn, mode: "page" })}>
          Fit page</button>
        <button onClick={() => setSettings({ ...reset, mode: settings.mode, turn: (settings.turn + 1) % 4 })}>
          <RotateCw/>90°</button>
        <button onClick={() => setSettings(reset)}>Reset</button>
      </div>
      <DisplaySlider label="Scale" min={5} max={200} value={settings.scale} onChange={scale => patch({ scale })}/>
      <DisplaySlider label="Left / right" min={-99} max={99} step={0.1} value={settings.x} onChange={x => patch({ x })}/>
      <DisplaySlider label="Up / down" min={-99} max={99} step={0.1} value={settings.y} onChange={y => patch({ y })}/>
      {fit.outside ? <p role="alert">Walls must fit inside the building canvas. Reduce the scale or adjust the position.</p>
        : <p>{fit.match ? "Fitted to the reference walls." : "Fitted to the drawing area."} Check the alignment and scale before applying.</p>}
    </>}
    {replacing && <p className="blueprint-warning">Replacing Floor {index + 1} clears its walls, openings, room names, room finishes and traced areas. Furniture, lights and stairs stay in place.</p>}
    <div className="project-actions">
      <button className="secondary-btn" onClick={close}>Cancel</button>
      {!loading && <button className={scan ? "secondary-btn" : "primary-btn"} onClick={() => input.current.click()}>
        <Upload/>{scan ? "Change image" : "Choose image"}
      </button>}
      {fit && <button className="primary-btn" disabled={fit.outside} onClick={() => apply({ type: "importBlueprint", index, fit })}>
        {replacing ? "Replace walls" : target ? "Apply blueprint" : "Add Floor " + (index + 1)}
      </button>}
    </div>
  </dialog>, document.body)
}
