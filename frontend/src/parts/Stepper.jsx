/** The plus and minus control. Moves a percentage up or down in steps. */
export function Stepper({ value, onChange, step = 5, limit = 30, label }) {
  const shown = `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}%`
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`Lower by ${step} percent`}
        disabled={value <= -limit}
        onClick={() => onChange(value - step)}
      >
        −
      </button>
      <output aria-live="polite">{shown}</output>
      <button
        type="button"
        aria-label={`Raise by ${step} percent`}
        disabled={value >= limit}
        onClick={() => onChange(value + step)}
      >
        +
      </button>
    </div>
  )
}
