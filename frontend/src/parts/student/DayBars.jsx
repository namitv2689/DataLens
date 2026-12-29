import { useState } from 'react'
import { rupees } from '../../lib/format.js'
import { HYPOTHETICAL, dayByDay, dayName, keptAside, listed } from '../../lib/student.js'
import { Panel } from '../Panel.jsx'

/** The living money at the end of each day until the next certain money. `move` is what might go to the startup. */
export function DayBars({ view, need, move, linked }) {
  const [chosen, setChosen] = useState(null)
  const { today, until } = view
  const days = dayByDay(view, need, move)
  const before = dayByDay(view, need)
  const kept = keptAside(view)
  const short = days.find((day) => day.left < kept)
  const top = Math.max(1, before[0].left, kept)
  const height = (value) => `${Math.max(0, Math.min(100, (100 * value) / top))}%`
  const picked = days.find((day) => day.date === chosen) ?? days[0]
  const step = Math.ceil(days.length / 6)
  const next = until.name ? 'your next certain money' : 'the end of the month'

  return (
    <Panel
      title={short ? `Your living money runs short on ${dayName(short.date, today)}` : `Your living money lasts until ${next}`}
      note={`What is left at the end of each day before ${dayName(until.date, today)}. Select a day.`}
    >
      <div className="scroll" role="region" aria-label="Living money by day" tabIndex={days.length > 45 ? 0 : undefined}>
        <div style={{ minWidth: days.length > 45 ? days.length * 14 : undefined }}>
          <div className="day-bars" role="group" aria-label={`Days until ${dayName(until.date, today)}`}>
            {days.map((day, i) => (
              <button
                key={day.date}
                type="button"
                aria-pressed={day === picked}
                aria-label={`${dayName(day.date, today)}, ${rupees(day.left)} left${day.due.length ? ', something is due' : ''}`}
                onClick={() => setChosen(day.date)}
              >
                {day.due.length > 0 && <em />}
                {linked && <i className="ghost" style={{ height: height(before[i].left) }} />}
                <i className={day.left < kept ? 'bar loss' : 'bar'} style={{ height: height(day.left) }} />
              </button>
            ))}
            {kept > 0 && <span className="kept-line" style={{ bottom: height(kept) }} />}
          </div>
          <div className="day-names" aria-hidden="true">
            {days.map((day, i) => (
              <span key={day.date}>{i % step === 0 ? Number(day.date.slice(8)) : ''}</span>
            ))}
          </div>
        </div>
      </div>
      <p className="day-note" role="status">
        <b>{`${dayName(picked.date, today)}: `}</b>
        {`${rupees(picked.left)} left after ${rupees(need)} for the day${picked.due.length ? ` and ${listed(picked.due.map((due) => `${rupees(due.amount)} for ${due.name}${due.kind === 'debt' ? ' (you owe)' : ''}`))}` : ''}.`}
      </p>
      <ul className="legend">
        <li>
          <span className="key" style={{ '--color': 'var(--chart-main)' }} />
          {linked ? 'Left after the move' : 'Left that day'}
        </li>
        {linked && (
          <li>
            <span className="key ghost" />
            Left without the move
          </li>
        )}
        <li>
          <span className="key dot" />
          Something is due
        </li>
        {kept > 0 && (
          <li>
            <span className="key line dashed" style={{ '--color': 'var(--chart-kept)' }} />
            Kept aside
          </li>
        )}
      </ul>
      <p className="small-print">{HYPOTHETICAL}</p>
    </Panel>
  )
}
