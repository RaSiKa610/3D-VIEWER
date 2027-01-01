import { useCallback, useState } from "react"
import { placementIssue, yardItem, yardLimit } from "./landscape"

const idle = { index: null, placing: null, error: "" }

export default function useYard(history, dispatch, plan, rooms) {
  const [state, set] = useState(idle)
  const [above, setAbove] = useState(false)
  const { yard, levels } = history
  const { items } = yard
  const { index, placing, error } = state
  const current = items[index]
  const cancel = useCallback(() => set(idle), [])
  const select = index => set({ ...idle, index })
  const change = (value, gesture) => dispatch({ yard: { ...yard, ...value }, gesture })
  const issue = item => placementIssue(item, plan, levels[0].walls, rooms)
  function replace(item, gesture) {
    const error = issue(item)
    if (error) return set({ ...state, error })
    change({ items: items.map((old, i) => index === i ? item : old) }, gesture)
    select(index)
  }
  function begin(kind) {
    set({ ...idle, placing: yardItem(kind, 0, 0) })
  }
  function place(item) {
    const error = issue(item)
    if (error) return set({ ...state, error })
    if (current) replace(item)
    else if (items.length < yardLimit) {
      change({ items: [...items, item] })
      select(items.length)
    }
  }
  function modify(patch, gesture) {
    if (placing) set({ ...state, error: "", placing: { ...placing, ...patch } })
    else if (current) replace({ ...current, ...patch }, gesture)
  }
  function remove() {
    if (current) change({ items: items.filter((_, i) => i !== index) })
    cancel()
  }
  const obstructed = () => set({ ...state, error: "Choose visible ground or switch to Top view." })
  return { yard, above, setAbove, index, placing, error, current, select, cancel, change, issue, obstructed,
    begin, place, modify, remove, move: () => set({ ...idle, index, placing: current }) }
}
