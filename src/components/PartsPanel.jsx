import { useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  Box, ChevronDown, ChevronRight, Eye, EyeOff, Focus, Folder, FolderOpen,
  ListTree, Redo2, Search, Undo2, X,
} from "lucide-react"
import { hierarchyRows, modelHierarchy, togglePart } from "./modelHierarchy"

const pageSize = 100

export function PartList({ model, parts, selected, onSelect, onVisibility, onFocus, locked }) {
  const tree = useMemo(() => modelHierarchy(model), [model])
  const hidden = useMemo(() => new Set(parts.hidden.map(item => item.mesh)), [parts.hidden])
  const active = selected?.mesh
  const [previous, setPrevious] = useState(active)
  const [expanded, setExpanded] = useState(() => {
    const folders = new Set(tree.leaves.get(active)?.parents)
    if (tree.roots.length === 1 && tree.roots[0].children) folders.add(tree.roots[0].id)
    return folders
  })
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(null)
  const list = useRef(null)
  const rows = useMemo(() => hierarchyRows(tree, expanded, query), [tree, expanded, query])
  const activeIndex = rows.indexOf(tree.leaves.get(active))
  const pages = Math.ceil(rows.length / pageSize)
  const current = Math.max(0, Math.min(pages - 1, page ?? Math.floor(activeIndex / pageSize)))
  const start = current * pageSize

  // A pick in the canvas can fall outside the current search, page or branch.
  if (active !== previous) {
    setPrevious(active)
    if (tree.leaves.has(active)) {
      if (activeIndex < 0) setQuery("")
      setExpanded(new Set([...expanded, ...tree.leaves.get(active).parents]))
      setPage(null)
    }
  }

  useLayoutEffect(() => {
    const panel = list.current
    const row = panel.querySelector('[aria-current="true"]')
    if (row) {
      if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop
      else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
        panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight
      }
    } else panel.scrollTop = 0
  }, [active, current, query])

  function search(value) {
    setQuery(value)
    setPage(0)
  }

  function toggleGroup(id) {
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPage(current)
    setExpanded(next)
  }

  return (
    <div className="part-browser" id="model-parts">
      <div className="part-search">
        <Search/>
        <input type="search" placeholder="Search parts or groups" aria-label="Search parts or groups"
          value={query} onChange={e => search(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Escape") {
              e.stopPropagation()
              search("")
            }
            if (e.key === "Enter") {
              const match = rows.find(row => row.mesh)
              if (match) onSelect(match.mesh)
            }
          }}/>
        {query && <button aria-label="Clear search" onClick={() => search("")}><X/></button>}
      </div>
      <div className="part-list" ref={list} role="group" aria-label="Model hierarchy">
        {!rows.length && <p role="status">No matching parts</p>}
        {rows.slice(start, start + pageSize).map(row => {
          const { mesh, id, name } = row
          const style = { paddingLeft: 5 + Math.min(5, row.parents.length) * 12 }
          if (!mesh) {
            const open = !!query.trim() || expanded.has(id)
            return (
              <button key={id} className="part-folder" style={style} aria-expanded={open}
                disabled={!!query.trim()} onClick={() => toggleGroup(id)} title={name}>
                {open ? <><ChevronDown/><FolderOpen/></> : <><ChevronRight/><Folder/></>}
                <span>{name}</span><small>{row.count}</small>
              </button>
            )
          }
          const visible = parts.isolated ? parts.isolated.mesh === mesh : !hidden.has(mesh)
          const canToggle = !visible || (!parts.isolated && hidden.size < model.stats.meshCount - 1)
          const action = visible ? "Hide " : "Show "
          return (
            <div key={id} className="part-row" aria-current={mesh === active} style={style}>
              <button className="part-pick" data-hidden={!visible} title={visible ? name : "Show and select " + name}
                aria-pressed={mesh === active} onClick={() => onSelect(mesh)}>
                <Box/><span>{name}</span>
              </button>
              {mesh === active && <button className="part-action" disabled={locked} title="Focus selected"
                aria-label={"Focus " + name} onClick={() => onFocus(mesh)}><Focus/></button>}
              <button className="part-action" disabled={!canToggle} aria-label={action + name}
                title={canToggle ? action + name : "Keep one part visible"}
                onClick={() => onVisibility(togglePart(parts, { mesh, name: model.labels.get(mesh) }, model.stats.meshCount),
                  visible ? "hide part" : "show part")}>
                {visible ? <Eye/> : <EyeOff/>}
              </button>
            </div>
          )
        })}
      </div>
      {pages > 1 && <div className="part-pages">
        <button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
        <span>{current + 1} / {pages}</span>
        <button disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>Next</button>
      </div>}
      {model.stats.meshCount === 1 && <p>This model contains one selectable mesh.</p>}
    </div>
  )
}

export default function PartsPanel({ history, onStep, blocked, picking, ...props }) {
  const [open, setOpen] = useState(false)
  const count = props.model?.stats.meshCount
  const expanded = !!count && open && !picking
  const undo = history.past.at(-1)?.title
  const redo = history.future.at(-1)?.title
  return (
    <>
      <div className="part-bar">
        <button className="part-toggle" title="Model hierarchy" disabled={!count || picking}
          aria-expanded={expanded} aria-controls={expanded ? "model-parts" : undefined} onClick={() => setOpen(!open)}>
          <ListTree/>Parts {count && <small>{count}</small>}{expanded ? <ChevronDown/> : <ChevronRight/>}
        </button>
        <button className="icon-btn" aria-label="Undo" aria-keyshortcuts="Control+Z Meta+Z"
          title={undo ? "Undo " + undo + " (Ctrl/⌘ Z)" : "Undo"} disabled={blocked || !undo}
          onClick={() => onStep("undo")}><Undo2/></button>
        <button className="icon-btn" aria-label="Redo" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
          title={redo ? "Redo " + redo + " (Ctrl/⌘ Shift Z)" : "Redo"} disabled={blocked || !redo}
          onClick={() => onStep("redo")}><Redo2/></button>
      </div>
      {expanded && <PartList {...props}/>}
    </>
  )
}
