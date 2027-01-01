export default function DisplaySlider({ label, value, onChange, min = 0, max = 100, step = 1, unit = "%", disabled }) {
  return (
    <label className="spread-control">
      <span>{label} <b aria-hidden="true">{value}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={value + unit}
        disabled={disabled} onChange={event => onChange(event.target.valueAsNumber)}/>
    </label>
  )
}
