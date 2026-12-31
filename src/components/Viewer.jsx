import { Canvas, useLoader, useThree } from "@react-three/fiber"
import {
  useGLTF,
  Environment,
  Html,
  useProgress,
  useAnimations,
} from "@react-three/drei"
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, DoubleSide, Plane } from "three"
import { OBJLoader } from "three-stdlib"
import {
  Box, Upload, ScanLine, Focus, Orbit, Lock, Unlock, Camera, RotateCcw, Play, Pause, X,
  Ruler, Check, Layers, Slice, ArrowLeftRight, MapPin, Eye, EyeOff, Columns2, Film,
} from "lucide-react"
import { MeasureGuide, MeasureSettings } from "./MeasureTools"
import useSurfaceMeasurement from "./useSurfaceMeasurement"
import AnnotationTools from "./AnnotationTools"
import ProjectTools from "./ProjectTools"
import ExportModel from "./ExportModel"
import TurntableDialog from "./TurntableDialog"
import ARPreview from "./ARPreview"
import ComparisonTools from "./ComparisonTools"
import ComparisonScene from "./ComparisonScene"
import AnnotationLayer from "./AnnotationLayer"
import { screenshotCanvas, surfaceAnchor } from "./annotations"
import PartTools from "./PartTools"
import PartsPanel from "./PartsPanel"
import { partVisible, revealPart, selectPart } from "./modelHierarchy"
import { createHistory, historyShortcut, recordChange, stepHistory } from "./editHistory"
import MaterialEditor from "./MaterialEditor"
import { bindMaterials, emptyEdits } from "./materials"
import { addPoint, measurementLabel, pickPoint } from "./measurements"
import { headphones, disposeHeadphones, headphoneOffset } from "./headphones"
import { planExplosion } from "./explodedView"
import { attachSection, sectionAxes, startSection, updateSection } from "./crossSection"
import StudioLight from "./StudioLight"
import SceneLights from "./SceneLights"
import LightingEditor from "./LightingEditor"
import DisplaySlider from "./DisplaySlider"
import { defaultLighting, backdropStyle } from "./lighting"
import { Component, createRef, lazy, Suspense, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useState, useRef, useMemo } from "react"
import { disposeUpload, viewerModel, setWireframe as applyWireframe } from "./modelUpload"
import { loadHint } from "./modelFormats"
import { applyPartVisibility, focusMesh, highlightMesh, isMeshClick, setPlayback, stopOrbit } from "./viewerControls"
import ViewerCamera from "./ViewerCamera"
import ViewPresets from "./ViewPresets.jsx"
import { cameraSnapshot, currentView } from "./viewPresets.js"

const MeasurementMarks = lazy(() => import("./MeasurementMarks"))

/* ---------------- LOADER ---------------- */

function Loader() {
  const { progress } = useProgress()

  return (
    <Html center>
      <div className="loader">
        Loading... {progress.toFixed(0)}%
      </div>
    </Html>
  )
}

class LoadBoundary extends Component {
  state = { failed: false }

  componentDidCatch() {
    this.props.onError?.()
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function FittedModel({ object, wireframe, onModel, onSelect, selected, onPick, spread, axis,
  sampleOffset, section, parts, edits, pins, overlay, parser, lighting, shadows, capture }) {
  const model = useMemo(() => viewerModel(object, parser), [object, parser])
  const { position, scale, stats } = model
  useEffect(() => { onModel(model) }, [onModel, model])
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    const restore = applyPartVisibility(object, parts)
    invalidate()
    return restore
  }, [object, parts, invalidate])

  const gl = useThree(state => state.gl)
  const { targets, values } = edits
  const bindings = useRef(null)
  // Bind before clipping and highlighting so both operate on the edited slots.
  useLayoutEffect(() => {
    const active = bindMaterials(targets)
    bindings.current = active
    return active.restore
  }, [targets])
  useLayoutEffect(() => {
    bindings.current.update(values)
    invalidate()
  }, [values, invalidate])

  const cutting = !!section
  const plane = useMemo(() => cutting ? new Plane() : null, [cutting])
  useLayoutEffect(() => {
    if (plane) return attachSection(object, gl, plane)
  }, [object, gl, plane, targets])

  useLayoutEffect(() => {
    if (plane) updateSection(plane, stats, section)
    invalidate()
  }, [plane, section, stats, invalidate])

  const frame = useRef()
  const get = useThree(state => state.get)
  useImperativeHandle(capture, () => ({ get, group: frame.current, plane, radius: stats.radius }),
    [get, plane, stats])
  const plan = useRef(null)
  const expanded = spread !== null
  useLayoutEffect(() => {
    if (!expanded) return
    const container = frame.current
    const layout = planExplosion(object, stats, axis, sampleOffset)
    plan.current = layout
    return () => {
      layout?.apply(0)
      container.scale.setScalar(1)
      plan.current = null
      invalidate()
    }
  }, [expanded, object, stats, axis, sampleOffset, invalidate])

  useLayoutEffect(() => {
    if (!plan.current) return
    frame.current.scale.setScalar(plan.current.apply(spread / 100))
    invalidate()
  }, [spread, axis, object, invalidate])

  useLayoutEffect(() => {
    applyWireframe(object, wireframe)
  }, [object, wireframe, targets])

  // The selection tint is a clone. Refresh it when undo changes the base finish.
  useLayoutEffect(() => {
    const restore = selected && !selected.editing ? highlightMesh(selected.mesh) : undefined
    invalidate()
    return restore
  }, [object, wireframe, selected, plane, invalidate, targets, values])

  return (
    <>
      <SceneLights model={model} lighting={lighting} shadows={shadows}/>
      <group ref={frame}>
        {pins.length > 0 && <AnnotationLayer labels={pins} overlay={overlay} plane={plane}/>}
        <group position={position} scale={scale}>
          <primitive object={object} onClick={!onSelect ? undefined : event => {
            if (!isMeshClick(event)) return
            event.stopPropagation()
            if (onPick) {
              onPick(event, plane)
              return
            }
            const mesh = event.object
            if (!model.slots.has(mesh)) return
            onSelect(current => current?.mesh === mesh ? null :
              selectPart(model, mesh, event.face?.materialIndex, !!current?.editing))
          }} />
        </group>
      </group>
    </>
  )
}

function AnimatedModel({ scene, animations, actionRef, onAnimationReady, playing, ...props }) {
  const { actions } = useAnimations(animations, scene)
  const action = animations.length ? actions[animations[0].name] : null
  useEffect(() => {
    if (!actionRef) return
    action?.play()
    actionRef.current = action
    onAnimationReady(Boolean(action))
    return () => {
      actionRef.current = null
      action?.stop()
    }
  }, [action, actionRef, onAnimationReady])
  useLayoutEffect(() => {
    if (action) setPlayback(action, playing)
  }, [action, playing])
  return <FittedModel object={scene} {...props} />
}

function GLTFModel({ url, ...props }) {
  const { scene, animations, parser } = useGLTF(url)
  useEffect(() => () => disposeUpload(scene), [scene])
  return <AnimatedModel scene={scene} animations={animations} parser={parser} {...props}/>
}

function AdditionalModel({ upload, animation, ...props }) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    let object
    async function load() {
      const { readAdditionalModel } = await import("./additionalModels")
      if (controller.signal.aborted) return
      object = await readAdditionalModel(upload, controller.signal)
      if (object) setResult({ object })
    }
    load().catch(error => {
      if (!controller.signal.aborted) setResult({ error })
    })
    return () => {
      controller.abort()
      if (object) disposeUpload(object)
    }
  }, [upload])

  if (result?.error) throw result.error
  if (!result) return props.onSelect ? <Html center><div className="loader">Reading {upload.format.toUpperCase()}…</div></Html> : null
  if (upload.format === "fbx") {
    return <AnimatedModel scene={result.object} animations={result.object.animations} {...animation} {...props}/>
  }
  return <FittedModel object={result.object} {...props}/>
}

function IndexedModel({ geometry, ...props }) {
  const mesh = useMemo(() => {
    const buffer = new BufferGeometry()
    buffer.setAttribute("position", new BufferAttribute(geometry.positions, 3))
    buffer.setAttribute("normal", new BufferAttribute(geometry.normals, 3))
    buffer.setIndex(new BufferAttribute(geometry.indices, 1))
    const object = new Mesh(buffer, new MeshStandardMaterial({ side: DoubleSide, roughness: 0.75 }))
    // Show the broad side of tall Z-up scans rather than looking along their length.
    buffer.computeBoundingBox()
    const { min, max } = buffer.boundingBox
    if (max.z - min.z > Math.max(max.y - min.y, max.x - min.x)) {
      object.rotation.x = -Math.PI / 2
    }
    return object
  }, [geometry])
  useEffect(() => () => {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }, [mesh])
  return <FittedModel object={mesh} {...props} />
}

function OBJModel({ url, ...props }) {
  const object = useLoader(OBJLoader, url)
  useEffect(() => () => disposeUpload(object), [object])
  return <FittedModel object={object} {...props} />
}

function Sample({ finish, ...props }) {
  const object = useMemo(() => headphones(finish), [finish])
  useEffect(() => () => disposeHeadphones(object), [object])
  return <FittedModel object={object} sampleOffset={headphoneOffset} {...props} />
}

function Model({ upload, animation, ...props }) {
  if (upload.sample) return <Sample finish={upload.sample} {...props}/>
  if (upload.geometry) return <IndexedModel geometry={upload.geometry} {...props}/>
  if (upload.format === "obj") return <OBJModel url={upload.url} {...props}/>
  if (upload.format === "glb") return <GLTFModel url={upload.url} {...animation} {...props}/>
  return <AdditionalModel upload={upload} animation={animation} {...props}/>
}

const originalParts = { hidden: [], isolated: null }
const originalMaterials = emptyEdits()

function ReferenceModel({ comparison, update, lighting, shadows }) {
  const { upload, wireframe } = comparison
  const ready = useCallback(({ stats }) => {
    update(current => current?.upload === upload ? { ...current, stats } : current)
  }, [update, upload])
  if (!upload || upload.file) return null
  return (
    <LoadBoundary fallback={null} onError={() => {
      update(current => current?.upload === upload
        ? { ...current, error: "Could not load model B. " + loadHint(upload.format) } : current)
    }}>
      <Suspense fallback={null}>
        <Model upload={upload} onModel={ready} wireframe={wireframe} lighting={lighting} shadows={shadows}
          parts={originalParts} spread={null} edits={originalMaterials} pins={[]}/>
      </Suspense>
    </LoadBoundary>
  )
}

/* ---------------- VIEWER ---------------- */

function Viewer({ upload, onReset }) {
  const [model, setModel] = useState(null)
  const [inAR, setInAR] = useState(false)
  const [turntable, setTurntable] = useState(false)
  const capture = useRef(null)
  const [comparison, setComparison] = useState(null)
  const stats = model?.stats
  const cloud = stats?.meshCount === 0
  const actionRef = useRef(null)
  const [wireframe, setWireframe] = useState(false)
  const [hasAnimation, setHasAnimation] = useState(false)
  const [isPlaying, setIsPlaying] = useState(true)
  const [autoRotate, setAutoRotate] = useState(false)
  const [environment, setEnvironment] = useState("local")
  const [lighting, setLighting] = useState(defaultLighting)
  const [selected, setSelected] = useState(null)
  const [history, setHistory] = useState(createHistory)
  const { edits, parts, labels } = history.current
  const filtered = !!parts.isolated || parts.hidden.length > 0
  const focusTarget = selected || parts.isolated
  const [locked, setLocked] = useState(false)
  const [view, setView] = useState({})
  const [spread, setSpread] = useState(null)
  const [section, setSection] = useState(null)
  const fullyClipped = section && section.position === (section.flipped ? 100 : 0)
  const [axis, setAxis] = useState("auto")
  const expanded = spread !== null
  const [measure, setMeasure] = useState(null)
  const [annotating, setAnnotating] = useState(false)
  const [draft, setDraft] = useState(null)
  const [showLabels, setShowLabels] = useState(true)
  const nextLabel = useRef(1)
  const overlay = useRef(null)
  const pins = useMemo(() => {
    if (!showLabels || measure) return []
    if (draft && !draft.title) return [...labels, { ...draft, color: "#ff945f", title: "New label" }]
    return labels
  }, [showLabels, measure, labels, draft])
  const pauseAnimation = !!measure || expanded || !!section || annotating || !!comparison || inAR || turntable
  const shadows = lighting.shadow > 0 && lighting.intensity > 0 && !section && !expanded && !inAR && !cloud
  const [snap, setSnap] = useState(false)
  const [units, setUnits] = useState(() => {
    const source = upload.format === "glb" ? "m" : ""
    return { source, display: source }
  })
  const label = measure ? measurementLabel(measure, stats.scale, units) : ""
  const surface = useSurfaceMeasurement(model, parts, measure, units)
  const measuredMesh = surface?.mesh
  const measuredPart = useMemo(() => measuredMesh ? { mesh: measuredMesh } : null, [measuredMesh])

  const controlsRef = useRef()
  const canvasRef = useRef(null)

  function record(field, update, title, gesture) {
    setHistory(current => recordChange(current, field, update, title, gesture))
  }

  function changeParts(next, title) {
    if (selected && !partVisible(next, selected.mesh)) setSelected(null)
    record("parts", next, title)
  }

  function pickPart(mesh) {
    if (!partVisible(parts, mesh)) changeParts(revealPart(parts, mesh), "show part")
    setSelected(selectPart(model, mesh, selected?.mesh === mesh ? selected.slot : 0, !!selected?.editing))
  }

  function framePart(mesh) {
    if (locked || !controlsRef.current) return
    setAutoRotate(false)
    focusMesh(controlsRef.current, mesh)
  }

  const blocked = !!draft || !!comparison || inAR || turntable
  const step = useCallback(direction => {
    if (blocked) return
    const next = stepHistory(history, direction)
    if (next === history) return
    if (selected && !partVisible(next.current.parts, selected.mesh)) setSelected(null)
    setHistory(next)
  }, [blocked, history, selected])

  useEffect(() => {
    if (blocked) return
    function shortcut(event) {
      const direction = historyShortcut(event)
      if (!direction) return
      event.preventDefault()
      step(direction)
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [blocked, step])

  const takeScreenshot = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement("a")
    link.download = "screenshot.png"
    const reading = surface?.ready ? { label: surface.name + " · " + surface.label, scope: surface.scope } : null
    link.href = screenshotCanvas(canvas, overlay.current?.querySelector("canvas"), reading, lighting).toDataURL("image/png")
    link.click()
  }

  useEffect(() => {
    if (!selected && !measure && !annotating && !comparison) return
    function handleKey(event) {
      if (event.key === "Escape") {
        if (comparison) {
          setComparison(null)
          return
        }
        if (draft) {
          setDraft(null)
          return
        }
        setAnnotating(false)
        setMeasure(null)
        setSelected(null)
      }
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [selected, measure, annotating, draft, comparison])

  function chooseView(preset) {
    setAutoRotate(false)
    setView({ preset })
  }

  const stopRotation = () => {
    setAutoRotate(false)
    if (controlsRef.current) stopOrbit(controlsRef.current)
  }

  function compare() {
    stopRotation()
    const controls = controlsRef.current
    const direction = controls.object.position.clone().sub(controls.target).normalize()
    setComparison({
      views: { a: createRef(), b: createRef(), pairRef: createRef(), direction, home: direction,
        orthographic: !!controls.object.isOrthographicCamera },
      upload: null, revision: 0, stats: null, wireframe, linked: true,
    })
  }

  function toggleMeasure() {
    if (measure) {
      setMeasure(null)
      return
    }
    stopRotation()
    setAnnotating(false)
    setSelected(null)
    setSpread(null)
    setMeasure({ mode: "distance", points: [], mesh: selected?.mesh ?? null })
  }

  function handleMeasure(event, plane) {
    if (surface) {
      if (surface.visible.length > 1 && surface.visible.includes(event.object)) {
        setMeasure({ ...measure, mesh: event.object === surface.mesh ? null : event.object })
      }
      return
    }
    const point = pickPoint(event, snap, plane)
    setMeasure(current => addPoint(current, point))
  }

  function openAnnotations(label = null) {
    stopRotation()
    setSelected(null)
    setMeasure(null)
    setAnnotating(true)
    setShowLabels(true)
    setDraft(label)
  }

  function placeLabel(event) {
    if (draft) return
    setShowLabels(true)
    setDraft({ id: nextLabel.current++, anchor: surfaceAnchor(event), title: "", note: "" })
  }

  function saveLabel(label) {
    const original = labels.find(item => item.id === label.id)
    if (!original) record("labels", [...labels, label], "add label")
    else if (original.title !== label.title || original.note !== label.note || original.color !== label.color) {
      record("labels", labels.map(item => item === original ? label : item), "edit label")
    }
    setDraft(null)
  }

  function changeSection(next) {
    setSpread(null)
    setSelected(null)
    setSection(next)
  }

  function snapshot() {
    const controls = controlsRef.current
    return {
      ...cameraSnapshot(controls),
      time: actionRef.current?.time ?? null, playing: isPlaying && !annotating,
      locked, wireframe, environment, lighting, spread, axis, section, parts, edits, labels, showLabels,
      measure: surface ? { ...measure, mesh: surface.mesh } : measure, units, snap,
    }
  }

  function restore(project) {
    stopRotation()
    setView({ saved: { position: project.position, target: project.target, orthoZoom: project.orthoZoom } })
    const action = actionRef.current
    if (action && project.time !== null) {
      action.time = project.time
      action.getMixer().update(0)
    }
    setIsPlaying(project.playing)
    setLocked(project.locked)
    setSelected(null)
    setAnnotating(false)
    setWireframe(project.wireframe)
    setEnvironment(project.environment)
    setLighting(project.lighting ?? defaultLighting)
    setSpread(project.spread)
    setAxis(project.axis)
    setSection(project.section)
    setHistory(createHistory(project))
    nextLabel.current = project.labels.length + 1
    setShowLabels(project.showLabels)
    setMeasure(project.measure)
    setUnits(project.units)
    setSnap(project.snap)
  }

  const modelProps = {
    onModel: setModel, spread, axis, section, parts, edits, overlay, lighting, shadows,
    wireframe: comparison?.wireframe ?? wireframe,
    capture: turntable ? capture : null,
    selected: comparison || turntable ? null : measuredPart || selected, onSelect: comparison ? null : setSelected,
    pins: comparison || turntable ? [] : pins, onPick: measure ? handleMeasure : annotating ? placeLabel : null,
  }

  return (
    <div className={comparison ? "viewer-layout comparing" : "viewer-layout"}>

      <aside className="sidebar" aria-label="Model controls">
        <div className="sidebar-header">
          <Box size={23}/>
          <h1 title={upload.name}>{upload.name}</h1>
          <ProjectTools upload={upload} model={model} disabled={!stats || !!draft}
            snapshot={snapshot} onRestore={restore}/>
        </div>
        {!cloud && <PartsPanel model={model} parts={parts} selected={selected} locked={locked}
          onSelect={pickPart} onVisibility={changeParts} onFocus={framePart}
          history={history} onStep={step} blocked={blocked} picking={!!measure || annotating}/>}
        {cloud ? <div className="display-tool">
          <h2>Point cloud</h2>
          <p>This PLY contains points without faces. You can inspect, compare and capture it. Surface tools need a mesh.</p>
        </div> : <div className="viewer-tools">
          <button className="measure-toggle" disabled={!stats || !!fullyClipped || !!draft} onClick={toggleMeasure} aria-pressed={!!measure}>
            {measure ? <><Check/>Done</> : <><Ruler/>Measure</>}
          </button>
          <button className="measure-toggle" disabled={!stats || !!draft} aria-pressed={annotating}
            onClick={() => annotating ? setAnnotating(false) : openAnnotations()}>
            {annotating ? <><Check/>Done</> : <><MapPin/>Annotate</>}
          </button>
          {labels.length > 0 && !measure && !draft && (
            <button className="icon-btn" aria-label={showLabels ? "Hide labels" : "Show labels"}
              title={showLabels ? "Hide labels" : "Show labels"} onClick={() => setShowLabels(!showLabels)}>
              {showLabels ? <Eye/> : <EyeOff/>}
            </button>
          )}
        </div>}
        {annotating && (
          <AnnotationTools labels={labels} draft={draft} onEdit={openAnnotations} onSave={saveLabel}
            onCancel={() => setDraft(null)} onDelete={id => record("labels", labels.filter(item => item.id !== id), "delete label")}/>
        )}
        {measure && (
          <MeasureSettings measure={measure} setMeasure={setMeasure} format={upload.format}
            surface={surface} model={model} cut={!!section}
            size={stats.size} units={units} setUnits={setUnits} snap={snap} setSnap={setSnap}/>
        )}
        {selected?.editing && (
          <MaterialEditor selected={selected} edits={edits}
            setEdits={(next, title, gesture) => record("edits", next, title, gesture)}
            onSlot={slot => setSelected({ ...selected, slot })} onDone={() => setSelected(null)}/>
        )}
        <div className="tool-group">
          <h2>Display</h2>
          <LightingEditor lighting={lighting} setLighting={setLighting} environment={environment}
            setEnvironment={setEnvironment} cloud={cloud} paused={!!section || expanded}/>
          <button className="compare-start" disabled={!stats || !!draft || !!fullyClipped} onClick={compare}>
            <Columns2/>Compare models
          </button>
          {!cloud && <ARPreview model={model} upload={upload} edits={edits} sourceUnit={units.source}
            disabled={!stats || !!draft} onActive={setInAR}/>}
          {!cloud && <div className="toggle-row">
            <button aria-pressed={!wireframe} onClick={() => setWireframe(false)}><Box/>Solid</button>
            <button aria-pressed={wireframe} onClick={() => setWireframe(true)}><ScanLine/>Wireframe</button>
          </div>}
          {stats && !cloud && !measure && (
            <div className="display-tool">
              <button aria-pressed={!!section} onClick={() => changeSection(section ? null : startSection(stats))}>
                <Slice/>{section ? (filtered ? "Clear cut" : "Show full model") : "Cross-section"}
              </button>
              {section && (
                <>
                  <DisplaySlider label="Cut position" value={section.position}
                    onChange={position => changeSection({ ...section, position })}/>
                  <div className="toggle-row" role="group" aria-label="Cut direction">
                    {sectionAxes.map((axis, i) => (
                      <button key={axis} disabled={!stats.size[i]} aria-pressed={section.axis === axis}
                        onClick={() => changeSection({ ...section, axis })}>{axis.toUpperCase()}</button>
                    ))}
                    <button className="flip-cut" aria-pressed={section.flipped} title="Show the opposite side"
                      onClick={() => changeSection({ ...section, flipped: !section.flipped })}>
                      <ArrowLeftRight/>Flip
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          {section && measure && (
            <div className="display-tool"><p>{section.axis.toUpperCase()} cut at {section.position}%. Finish measuring to adjust.</p></div>
          )}
          {stats && !cloud && !measure && (
            <div className="display-tool">
              <button disabled={stats.meshCount < 2 || stats.hasSkin} aria-pressed={expanded}
                onClick={() => {
                  setSection(null)
                  setSpread(expanded ? null : 60)
                }}>
                <Layers/>{expanded ? "Reassemble" : "Exploded view"}
              </button>
              {stats.meshCount < 2 ? <p>This file has one mesh. Separate parts are needed.</p>
                : stats.hasSkin && <p>Exploded view requires rigid meshes.</p>}
              {expanded && (
                <>
                  <DisplaySlider label="Separation" value={spread} onChange={setSpread}/>
                  <div className="toggle-row" role="group" aria-label="Separation direction">
                    {["auto", "x", "y", "z"].map(direction => (
                      <button key={direction} aria-pressed={axis === direction} onClick={() => setAxis(direction)}>
                        {direction === "auto" ? "Auto" : direction.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        <div className="tool-group">
          <h2>Camera</h2>
          <button disabled={!stats || locked} onClick={() => chooseView(null)}><RotateCcw/>Reset camera</button>
          <button disabled={!stats || locked || !!measure || annotating} aria-pressed={autoRotate}
            onClick={() => autoRotate ? stopRotation() : setAutoRotate(true)}>
            <Orbit/>{autoRotate ? "Stop rotation" : "Auto rotate"}
          </button>
          <button disabled={!stats} aria-pressed={locked} onClick={() => {
            if (!locked) stopRotation()
            setLocked(!locked)
          }}>
            {locked ? <Unlock/> : <Lock/>}{locked ? "Unlock camera" : "Lock camera"}
          </button>
          {!measure && focusTarget && (
            <button disabled={locked} onClick={() => framePart(focusTarget.mesh)}>
              <Focus/>{selected ? "Focus selected" : "Focus isolated"}
            </button>
          )}
        </div>
        {hasAnimation && (
          <div className="tool-group">
            <h2>Animation</h2>
            <button disabled={pauseAnimation} onClick={() => setIsPlaying(value => !value)}>
              {isPlaying && !pauseAnimation ? <Pause/> : <Play/>}
              {measure ? "Paused for measurement" : annotating ? "Paused for annotations" : section ? "Paused for cross-section" :
                expanded ? "Paused for exploded view" : isPlaying ? "Pause" : "Play"}
            </button>
          </div>
        )}
        <div className="tool-group actions">
          {!cloud && <ExportModel upload={upload} model={model} edits={edits} sourceUnit={units.source}
            filtered={filtered} disabled={!stats || !!draft}/>}
          <button disabled={!stats || !!fullyClipped || !!draft} aria-haspopup="dialog" onClick={() => setTurntable(true)}>
            <Film/>360° video
          </button>
          {turntable && <TurntableDialog name={upload.name} capture={capture} lighting={lighting}
            onClose={() => setTurntable(false)}/>}
          <button disabled={!stats || !!fullyClipped || !!draft} onClick={takeScreenshot}><Camera/>Screenshot</button>
          <button className="primary-btn" onClick={onReset}><Upload/>Open another</button>
        </div>
      </aside>

      <div className={!comparison && (measure || (annotating && !draft)) ? "canvas-area measuring" : "canvas-area"}
        data-background={lighting.background} style={backdropStyle(lighting)}>
        {stats && !comparison && (
          <ViewPresets locked={locked} getView={() => currentView(controlsRef.current)} onChoose={chooseView}/>
        )}
        {comparison ? (
          <ComparisonTools comparison={comparison} update={setComparison} upload={upload} stats={stats}/>
        ) : measure ? (
          <MeasureGuide measure={measure} setMeasure={setMeasure} label={label} surface={surface}/>
        ) : annotating ? (
          <div className="annotation-hint" role="status">
            <MapPin/>{draft ? "Enter a title and optional note" : fullyClipped ? "Move the cut to reveal the model" : "Pick a point on the model"}
          </div>
        ) : stats && (
          <div className="stats-panel" aria-live="polite">
            <div className="model-stats">
              {cloud ? <span>Points <b>{stats.vertexCount.toLocaleString()}</b></span> : <>
                <span>Meshes <b>{stats.meshCount.toLocaleString()}</b></span>
                <span>Vertices <b>{stats.vertexCount.toLocaleString()}</b></span>
                <span>Triangles <b>{stats.triangleCount.toLocaleString()}</b></span>
              </>}
            </div>
            {fullyClipped && <p className="selection">Model hidden. Move the slider or flip the cut.</p>}
            {selected && (
              <div className="selection">
                <span><strong>{selected.name}</strong> {selected.vertices.toLocaleString()} vertices · {selected.triangles.toLocaleString()} triangles</span>
                <button aria-label="Clear selection" onClick={() => setSelected(null)}><X/></button>
              </div>
            )}
          </div>
        )}

        {!comparison && !turntable && pins.length > 0 && (
          <div className="pin-layer" ref={overlay}>
            <canvas aria-hidden="true"/>
            {pins.map(item => (
              <button key={item.id} disabled={!!draft} aria-label={"Edit label " + item.title}
                title={item.note || item.title} onClick={() => openAnnotations(item)}/>
            ))}
          </div>
        )}
        {!comparison && stats && !selected?.editing && !draft && (
          <PartTools parts={parts} count={stats.meshCount} selected={selected} onEdit={() => {
            setSelected({ ...selected, editing: true })
          }} onChange={(next, title) => {
            setSelected(null)
            changeParts(next, title)
          }}/>
        )}

        <Canvas
          camera={{ position: upload.geometry ? [0, 0, 2.6] : [3, 3, 5], fov: 60, near: 0.01 }}
          onPointerMissed={event => {
            if (event.type === "click") setSelected(null)
          }}
          dpr={upload.geometry ? 1 : undefined}
          frameloop={inAR || comparison || turntable || (upload.geometry && !autoRotate) ? "demand" : "always"}
          gl={{ preserveDrawingBuffer: true, toneMappingExposure: lighting.exposure / 100 }}
          shadows={shadows ? "percentage" : false}
          ref={canvasRef}
        >
          <LoadBoundary key={environment} fallback={environment === "local" ? null : <StudioLight/>}>
            <Suspense fallback={null}>
              {environment === "local" ? <StudioLight/> : <Environment preset={environment} />}
            </Suspense>
          </LoadBoundary>

          <LoadBoundary fallback={
            <Html center>
              <div role="alert" style={{ width: 260, textAlign: "center" }}>
                <p>Could not load {upload.name}. {loadHint(upload.format)}</p>
                <button className="primary-btn" onClick={onReset}>Choose another file</button>
              </div>
            </Html>
          }>
            <Suspense fallback={<Loader />}>
              <Model upload={upload} {...modelProps} animation={{
                actionRef, playing: isPlaying && !pauseAnimation, onAnimationReady: setHasAnimation,
              }}/>
            </Suspense>
          </LoadBoundary>

          {comparison && (
            <ComparisonScene comparison={comparison} radius={stats.radius}>
              <ReferenceModel key={comparison.revision} comparison={comparison} update={setComparison}
                lighting={lighting} shadows={shadows}/>
            </ComparisonScene>
          )}
          {!comparison && !turntable && measure && !surface && (
            <Suspense fallback={null}>
              <MeasurementMarks points={measure.points} label={label}/>
            </Suspense>
          )}
          <ViewerCamera controlsRef={controlsRef} request={view} stats={stats}
            enabled={!locked && !comparison && !inAR && !turntable} autoRotate={autoRotate && !inAR && !turntable}/>
        </Canvas>
      </div>

    </div>
  )
}

export default Viewer
