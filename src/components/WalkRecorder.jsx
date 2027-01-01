import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Download, Pause, Play, Square, Video } from "lucide-react"
import { recordWalk, videoLimit, videoTime } from "./walkVideo"
import "./walkVideo.css"

function Review({ clip, close }) {
  const dialog = useRef(null)
  const [saved, setSaved] = useState(false)
  useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog ref={dialog} className="project-dialog turn-dialog walk-review" aria-labelledby="clip-heading"
      onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); if (saved || clip.error) close() }}>
      <div className="project-heading"><h2 id="clip-heading">{clip.tour ? "Guided tour" : "Walkthrough video"}</h2></div>
      {clip.error ? <p role="alert">{clip.error}</p> : <>
        <video src={clip.url} aria-label="Recording preview" playsInline controls muted autoPlay/>
        <p className="turn-file">{clip.width} × {clip.height} · {videoTime(clip.seconds)} · {(clip.blob.size / 1048576).toFixed(1)} MB · Silent</p>
        {clip.note && <p role="status">{clip.note}</p>}
      </>}
      <div className="project-actions">
        <button className="secondary-btn" onClick={close}>{saved || clip.error ? "Close" : "Discard"}</button>
        {clip.url && <a className="primary-btn" download={clip.file} href={clip.url} onClick={() => setSaved(true)}>
          <Download/>Download {clip.extension.toUpperCase()}
        </a>}
      </div>
    </dialog>, document.body)
}

export default function WalkRecorder({ capture, walking, touring }) {
  const job = useRef(null)
  const [status, setStatus] = useState(null)
  const [clip, setClip] = useState(null)
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) job.current?.stop("Recording ended when the tab was hidden.")
    }
    document.addEventListener("visibilitychange", hidden)
    return () => {
      document.removeEventListener("visibilitychange", hidden)
      job.current?.dispose()
    }
  }, [])
  useEffect(() => {
    if (clip?.url) return () => URL.revokeObjectURL(clip.url)
  }, [clip])

  function start() {
    if (job.current || clip) return
    const source = capture.current
    try {
      if (touring && !source?.tour) throw new Error("Start a tour with at least one clear viewpoint first.")
      job.current = recordWalk(source, setStatus, result => {
        job.current = null
        source.tour?.pause()
        setStatus(null)
        if (result.error) return setClip(result)
        const name = touring ? "Guided-tour" : "Walkthrough"
        setClip({ ...result, tour: touring, url: URL.createObjectURL(result.blob),
          file: name + "-" + Date.now() + "." + result.extension })
      })
      source.tour?.restart()
    } catch (error) {
      job.current?.dispose()
      job.current = null
      setStatus(null)
      setClip({ error: error.message || "Could not start recording." })
    }
  }

  if (clip) return <Review clip={clip} close={() => setClip(null)}/>
  if (!walking) return null
  const title = (touring ? "Record from the first room" : "Record the 3D view") + " · Silent · " + videoLimit / 60 + " min max"
  const pauseLabel = status?.paused ? "Resume recording" : "Pause recording"
  return <div className={"walk-recorder" + (touring ? " guided" : "")} role="group" aria-label="Video recording">
    {!status ? <button onClick={start} title={title}><Video/>{touring ? "Record tour" : "Record"}</button>
      : status.finishing ? <span role="status">Finishing…</span> : <>
        <span className={status.paused ? "is-paused" : "is-recording"} title={title}>{videoTime(status.seconds)}</span>
        {!touring && <button title={pauseLabel} aria-label={pauseLabel} onClick={() => job.current?.pause(!status.paused)}>
          {status.paused ? <Play/> : <Pause/>}
        </button>}
        <button className="record-stop" title="Stop and preview" aria-label="Stop and preview" onClick={() => job.current?.stop()}>
          <Square fill="currentColor"/>Stop
        </button>
      </>}
  </div>
}
