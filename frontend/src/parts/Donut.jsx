import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { chartUnit, inUnit, percent, rupees } from '../lib/format.js'
import { Tip } from './Chart.jsx'
import { EmptyPanel } from './Empty.jsx'

const MOST = 8

/**
 * Each part's share of a total, as a ring beside a list. parts: [{ id, name, value }]
 * A part keeps its colour when another one disappears, so `parts` always holds them all.
 */
export function Donut({ label, parts, total, onPick }) {
  const known = parts
    .map((part, i) => ({ ...part, fill: `var(--share-${(i % MOST) + 1})` }))
    .filter(({ value }) => typeof value === 'number' && value !== 0)
  if (known.length === 0) return <EmptyPanel title="Nothing to show">There are no amounts in this period.</EmptyPanel>
  // A share of a total makes sense only when every part adds to it.
  const ring = known.every(({ value }) => value > 0)
  const sum = known.reduce((all, { value }) => all + value, 0)
  const largest = [...known].sort((a, b) => b.value - a.value)
  const slices = largest.length > MOST ? [
    ...largest.slice(0, MOST - 1),
    { id: 'rest', name: `${largest.length - MOST + 1} others`, value: largest.slice(MOST - 1).reduce((all, { value }) => all + value, 0), fill: 'var(--share-8)' },
  ] : largest
  const unit = chartUnit([sum])
  return (
    <div className="donut">
      {ring && (
        <figure aria-label={label}>
          <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 200, height: 200 }}>
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                innerRadius="64%"
                outerRadius="98%"
                paddingAngle={slices.length > 1 ? 1.5 : 0}
                startAngle={90}
                endAngle={-270}
                stroke="none"
                isAnimationActive={false}
              />
              <Tooltip
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const part = active && payload?.[0]?.payload
                  return part ? (
                    <Tip
                      title={part.name}
                      rows={[
                        { name: 'Amount', value: rupees(part.value), color: part.fill },
                        { name: 'Share', value: percent((100 * part.value) / sum) },
                      ]}
                    />
                  ) : null
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <figcaption>
            <span>{total}</span>
            <b>{inUnit(sum, unit)}</b>
            <span>{unit.name}</span>
          </figcaption>
        </figure>
      )}
      <ul className="shares">
        {slices.map((part) => {
          const line = (
            <>
              <span className="key" style={{ '--color': part.fill }} />
              <span>
                {part.name}
                <span className="muted">{rupees(part.value)}</span>
              </span>
              <b>{ring ? percent((100 * part.value) / sum) : ''}</b>
            </>
          )
          return (
            <li key={part.id}>
              {onPick && part.id !== 'rest' ? (
                <button type="button" aria-label={`Explain ${part.name}, ${rupees(part.value)}`} onClick={() => onPick(part.id)}>
                  {line}
                </button>
              ) : (
                <div>{line}</div>
              )}
            </li>
          )
        })}
      </ul>
      {!ring && <p className="muted">An amount is below zero, so shares of the total aren’t shown.</p>}
    </div>
  )
}
