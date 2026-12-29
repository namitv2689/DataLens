import { growth, FIGURES } from '../lib/figures.js'
import { percent, signedPercent } from '../lib/format.js'

/**
 * How a figure moved from the year before: an arrow, the size, and green or red where the
 * direction is clearly good or bad. A figure in percent moves by points.
 */
export function Change({ figure, now, before, against }) {
  const { inPercent, rising } = FIGURES[figure]
  if (typeof now !== 'number' || typeof before !== 'number') return null
  const change = inPercent ? now - before : growth(now, before)
  if (change === null) return null
  const size = inPercent ? percent(Math.abs(change)).replace('%', ' points') : signedPercent(change).slice(change ? 1 : 0)
  const still = /^0\.0/.test(size) || percent(change) === '0.0%'
  const good = still || !rising ? '' : change > 0 === (rising === 'good') ? 'good' : 'bad'
  return (
    <span className={`change ${good}`}>
      <span aria-hidden="true">{still ? '' : change > 0 ? '▲ ' : '▼ '}</span>
      <span className="sr-only">{still ? '' : change > 0 ? 'Up ' : 'Down '}</span>
      {still ? 'No change' : size}
      {against && ' '}
      {against && <span className="muted">{`from ${against}`}</span>}
    </span>
  )
}
