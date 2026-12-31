import { useEffect, useRef, useState } from "react"
import { Box, Columns2, Headphones, Link2, Link2Off, RotateCcw, ScanLine, Upload, X } from "lucide-react"
import LargeObjUpload from "./LargeObjUpload"
import { createUpload } from "./modelUpload"
import { modelAccept, modelLimits } from "./modelFormats"
import { triangleDifference } from "./compareViews"
import useUploadCleanup from "./useUploadCleanup"
import ViewPresets from "./ViewPresets.jsx"

function Stats({ stats, format, original }) {
  const size = stats.size.map(n => Number(n.toPrecision(4))).join(" × ")
  return (
    <div className="compare-stats">
      <div>
        {stats.meshCount === 0 ? <span>Points <b>{stats.vertexCount.toLocaleString()}</b></span> : <>
          <span>Meshes <b>{stats.meshCount.toLocaleString()}</b></span>
          <span>Vertices <b>{stats.vertexCount.toLocaleString()}</b></span>
          <span>Triangles <b>{stats.triangleCount.toLocaleString()}</b></span>
        </>}
      </div>
      <div>
        <span title="Original bounds along X, Y and Z">{size} {format === "glb" ? "m" : "model units"}</span>
        {original?.meshCount > 0 && stats.meshCount > 0 && <em>{triangleDifference(original, stats)}</em>}
      </div>
    </div>
  )
}

function Ready({ file, update }) {
  useEffect(() => {
    update(current => current?.upload?.file === file.source ? { ...current, upload: file } : current)
  }, [file, update])
  return null
}

export default function ComparisonTools({ comparison, update, upload, stats }) {
  const { views, linked, wireframe, upload: other, error } = comparison
  const { a, b, pairRef } = views
  const input = useRef(null)
  const [dragging, setDragging] = useState(false)
  useUploadCleanup(other)
  function change(patch) {
    update(current => ({ ...current, ...patch }))
  }
  function replace(file) {
    change({ upload: file, stats: null, error: "", revision: comparison.revision + 1 })
  }
  function choose(file) {
    if (!file) return
    try {
      replace(createUpload(file))
    } catch (err) {
      change({ error: err.message })
    }
  }
  function browse() {
    input.current.click()
  }

  return (
    <div className="comparison">
      <div className="compare-toolbar">
        <h2><Columns2/>Compare models</h2>
        <ViewPresets both getView={() => pairRef.current?.currentView()}
          onChoose={preset => change({ views: { ...views, direction: preset?.direction ?? views.home,
            orthographic: !!preset } })}/>
        <button aria-pressed={linked} onClick={() => change({ linked: !linked })}
          title={linked ? "Move cameras independently" : "Sync both cameras to model A"}>
          {linked ? <Link2/> : <Link2Off/>}{linked ? "Linked" : "Independent"}
        </button>
        <button onClick={() => pairRef.current?.reset()} title="Fit both models"><RotateCcw/>Reset</button>
        <button aria-pressed={wireframe} disabled={!stats.meshCount && !comparison.stats?.meshCount}
          onClick={() => change({ wireframe: !wireframe })}>
          <ScanLine/>Wireframe
        </button>
        <button className="compare-exit" onClick={() => update(null)}><X/>Exit</button>
      </div>
      <div className="compare-split">
        <section aria-label="Model A">
          <div className="compare-title"><b>A</b><h3 title={upload.name}>{upload.name}</h3></div>
          <div className="compare-orbit" ref={a}/>
          <Stats stats={stats} format={upload.format}/>
        </section>
        <section aria-label="Model B" className={dragging ? "dragging" : ""}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]) }}>
          <div className="compare-title">
            <b>B</b><h3 title={other?.name}>{other?.name || "Second model"}</h3>
            {other && <button onClick={() => replace(null)}><X/>Remove</button>}
          </div>
          <input ref={input} type="file" hidden accept={modelAccept}
            onChange={e => { choose(e.target.files[0]); e.target.value = "" }}/>
          <div className="compare-orbit" ref={b}/>
          {!other ? (
            <div className="compare-empty">
              <Box/>
              <strong>Drop a second model here</strong>
              <p>{modelLimits}</p>
              <div>
                <button className="primary-btn" onClick={browse}><Upload/>Choose file</button>
                <button className="secondary-btn" onClick={() => replace({
                  name: "Cobalt headphones", sample: "#397aff",
                })}><Headphones/>Try sample</button>
              </div>
              {error && <p className="compare-invalid" role="alert">{error}</p>}
            </div>
          ) : other.file ? (
            <LargeObjUpload key={comparison.revision} upload={other} onReset={() => replace(null)}>
              {ready => <Ready file={ready} update={update}/>}
            </LargeObjUpload>
          ) : !comparison.stats && !error && <p className="compare-empty" role="status">Loading model…</p>}
          {other && error && <div className="compare-error" role="alert">{error}<button onClick={browse}>Choose another</button></div>}
          {comparison.stats && <Stats stats={comparison.stats} original={stats} format={other.format}/>}
        </section>
      </div>
      <p className="compare-help">Drag to rotate · Scroll to zoom · Right-drag to pan · Each model is fitted to its own view</p>
    </div>
  )
}
