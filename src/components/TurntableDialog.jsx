import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Download, Film, RotateCcw, RotateCw, X } from "lucide-react"
import { modelName } from "./modelFormats"
import { degreesPerSecond, fps, turnFrames, withTurntable } from "./turntable"

export default function TurntableDialog({ name, capture, lighting, onClose }) {
  const dialog = useRef(null)
  const canvas = useRef(null)
  const job = useRef(null)
  const [frames, setFrames] = useState(turnFrames(6))
  const [clockwise, setClockwise] = useState(true)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState("")
  const [url, setUrl] = useState("")
  const busy = progress !== null
  const speed = Number(degreesPerSecond(frames).toFixed(1))
  const seconds = Number((frames / fps).toFixed(2))
  const file = modelName(name) + "-360.webm"

  // At high speeds two adjacent whole degrees can round to the same frame.
  // Keep keyboard increments precise by moving one frame at a time.
  function adjustSpeed(event) {
    const step = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    setFrames(Math.min(turnFrames(20), Math.max(turnFrames(2), frames + step)))
  }

  useLayoutEffect(() => {
    const panel = dialog.current
    panel.showModal()
    return () => {
      job.current?.abort()
      panel.close()
    }
  }, [])
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url)
  }, [url])

  async function create() {
    if (job.current) return
    const controller = new AbortController()
    const { signal } = controller
    job.current = controller
    setError("")
    setProgress(0)
    try {
      const { encodeTurntable } = await import("./turntableWebM")
      signal.throwIfAborted()
      if (!capture.current) throw new Error("The scene is still loading. Please try again.")
      const output = canvas.current
      const blob = await withTurntable(capture.current, output, lighting, draw =>
        encodeTurntable(output, draw, { frames, clockwise, signal, onProgress: setProgress }))
      if (!signal.aborted) setUrl(URL.createObjectURL(blob))
    } catch (err) {
      if (!signal.aborted) setError(err.message || "Could not create the video. Please try again.")
    } finally {
      job.current = null
      setProgress(null)
    }
  }

  function cancel() {
    if (job.current) job.current.abort()
    else onClose()
  }

  return createPortal(
    <dialog ref={dialog} className="project-dialog turn-dialog" aria-labelledby="turn-title"
      onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); cancel() }}>
      <div className="project-heading">
        <h2 id="turn-title">360° turntable</h2>
        <button className="icon-btn" aria-label={busy ? "Stop rendering" : "Close video export"} onClick={cancel}><X/></button>
      </div>
      <div className="turn-spec"><Film/>720p · {fps} fps · WebM <span>One full turn</span></div>
      {!busy && !url && <>
        <p>Use your current angle and lighting. The model is centered to fit the entire turn.</p>
        <label className="spread-control">
          <span>Duration <b aria-hidden="true">{seconds} s</b></span>
          <input type="range" min="2" max="20" step="any" value={seconds} aria-valuetext={seconds + " seconds"}
            onChange={e => setFrames(turnFrames(e.target.valueAsNumber))}/>
        </label>
        <label className="spread-control">
          <span>Rotation speed <b aria-hidden="true">{speed}°/s</b></span>
          <input type="range" min="18" max="180" step="any" value={speed} aria-valuetext={speed + " degrees per second"}
            onKeyDown={adjustSpeed}
            onChange={e => setFrames(turnFrames(360 / e.target.valueAsNumber))}/>
        </label>
        <div className="toggle-row" role="group" aria-label="Turn direction">
          <button aria-pressed={clockwise} onClick={() => setClockwise(true)}><RotateCw/>Clockwise</button>
          <button aria-pressed={!clockwise} onClick={() => setClockwise(false)}><RotateCcw/>Counterclockwise</button>
        </div>
        <p className="turn-note">Speed and duration adjust together. Animation pauses, and labels, measurements and selection highlights stay out of the video.</p>
        {lighting.background === "transparent" && <p className="turn-warning">Transparent areas will appear black in the video.</p>}
      </>}
      <canvas hidden={!busy} ref={canvas} width="1280" height="720" aria-label="Rendering preview"/>
      {busy && <>
        <progress value={progress} max={frames} aria-label="Rendering progress"/>
        <p role="status">{progress === frames ? "Finishing video…" : "Rendering · " + Math.floor(progress / frames * 100) + "%"}</p>
      </>}
      {url && <>
        <video src={url} controls muted loop playsInline autoPlay aria-label="Turntable preview"/>
        <p className="turn-file">{file} · {seconds} s</p>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="project-actions">
        {url ? <>
          <button className="secondary-btn" onClick={() => setUrl("")}>Edit settings</button>
          <a className="primary-btn" href={url} download={file}><Download/>Download WebM</a>
        </> : <>
          <button className="secondary-btn" onClick={cancel}>{busy ? "Cancel render" : "Cancel"}</button>
          {!busy && <button className="primary-btn" onClick={create}><Film/>Create video</button>}
        </>}
      </div>
    </dialog>, document.body
  )
}
