import { FIGURES } from '../lib/figures.js'
import { Value } from './Empty.jsx'
import { ExplainButton } from './ExplainButton.jsx'

/** A headline figure. `value` is already formatted, and is left out while there is no data. */
export function KeyFigure({ figure, value, note }) {
  return (
    <div className="key-figure">
      <h3>{FIGURES[figure].name}</h3>
      <div className="figure">
        <Value>{value}</Value>
      </div>
      {note && <p className="muted">{note}</p>}
      <ExplainButton figure={figure} />
    </div>
  )
}
