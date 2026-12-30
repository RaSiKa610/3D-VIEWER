import { useEffect, useId, useRef, useState } from "react"
import { Box, ChevronDown, Cuboid, Lock } from "lucide-react"
import { presets } from "./viewPresets.js"

export default function ViewPresets({ locked, getView, onChoose, both = false }) {
  const [menu, setMenu] = useState(null)
  const container = useRef(null)
  const toggle = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!menu) return
    function outside(event) {
      if (!container.current?.contains(event.target)) setMenu(null)
    }
    function escape(event) {
      if (event.key !== "Escape") return
      event.stopPropagation()
      setMenu(null)
      toggle.current.focus()
    }
    document.addEventListener("pointerdown", outside, true)
    document.addEventListener("keydown", escape, true)
    return () => {
      document.removeEventListener("pointerdown", outside, true)
      document.removeEventListener("keydown", escape, true)
    }
  }, [menu])

  function choose(preset) {
    setMenu(null)
    toggle.current.focus()
    onChoose(preset)
  }

  return (
    <div ref={container} className="view-presets" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null)
    }}>
      <button className="view-toggle" disabled={locked} ref={toggle} aria-expanded={!!menu}
        title={locked ? "Unlock the camera to change views" : "View presets"}
        aria-controls={menu ? id : undefined}
        onClick={() => setMenu(menu ? null : { active: getView() })}>
        {locked ? <Lock/> : <Box/>}Views<ChevronDown/>
      </button>
      {menu && (
        <div className="view-options" role="group" aria-label="View presets" id={id}>
          <h3>{both ? "Both models" : "View presets"}</h3>
          <div>
            {presets.map(preset => (
              <button key={preset.name} aria-label={preset.name} aria-pressed={menu.active === preset.name}
                onClick={() => choose(preset)}>
                {preset.name}{preset.axis ? <span aria-hidden="true">{preset.axis}</span> : <Box/>}
              </button>
            ))}
            <button aria-pressed={menu.active === "Perspective"} onClick={() => choose(null)}>
              Perspective<Cuboid/>
            </button>
          </div>
          <p>All presets except Perspective use orthographic projection.</p>
        </div>
      )}
    </div>
  )
}
