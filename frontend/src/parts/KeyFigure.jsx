import { FIGURES, writeFigure } from '../lib/figures.js'
import { rupees } from '../lib/format.js'
import { periodName, yearBefore } from '../lib/period.js'
import { useShared } from '../state.js'
import { Change } from './Change.jsx'
import { Value } from './Empty.jsx'
import { ExplainButton } from './ExplainButton.jsx'

/** A headline figure with its change from the year before, or the reason it is missing. */
export function KeyFigure({ figure, result, note, children }) {
  const { period } = useShared()
  const value = result?.now[figure]
  const missing = result && typeof value !== 'number'
  return (
    <div className="key-figure">
      <h3>{FIGURES[figure].name}</h3>
      <div className={`figure ${value < 0 ? 'loss' : ''} ${missing ? 'not-available' : ''}`}>
        {missing ? 'Not available' : <Value>{writeFigure(figure, value)}</Value>}
      </div>
      {missing ? (
        <p className="muted">{result.why[figure]}</p>
      ) : (
        <p>
          <Change
            figure={figure}
            now={value}
            before={result?.before?.[figure]}
            against={periodName(yearBefore(period))}
          />
        </p>
      )}
      {note && !missing && <p className="muted">{note}</p>}
      {children}
      <ExplainButton figure={figure} />
    </div>
  )
}

/** Twelve small bars behind a headline figure. Pressing one explains that month. */
export function MonthBars({ figure, months, nameOf }) {
  const { openFigure } = useShared()
  const values = months.map(({ now }) => now?.[figure] ?? null)
  const top = Math.max(0, ...values)
  const range = top - Math.min(0, ...values) || 1
  return (
    <div className="month-bars" role="group" aria-label={`${FIGURES[figure].name} by month`}>
      {months.map(({ month }, i) => {
        const value = values[i]
        const words = `${nameOf(month)}: ${rupees(value) ?? 'no entries'}`
        return (
          <button
            key={month}
            type="button"
            title={words}
            aria-label={`Explain ${words}`}
            disabled={value === null}
            onClick={() => openFigure(figure, { period: { start: month, months: 1 } })}
          >
            <span
              className={value < 0 ? 'loss' : ''}
              style={{
                top: `${(100 * (top - Math.max(0, value ?? 0))) / range}%`,
                height: value === null ? 0 : `max(2px, ${(100 * Math.abs(value)) / range}%)`,
              }}
            />
          </button>
        )
      })}
    </div>
  )
}
