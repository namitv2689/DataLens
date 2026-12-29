import { useRef, useState } from 'react'
import { MONTHS, between, firstMonth, monthName, yearName, yearOf } from '../lib/period.js'

/**
 * Choose a month, drag across several, or hold Shift to extend with the keyboard.
 * Months outside `first` to `final` hold no entries, so they are dimmed.
 */
export function MonthCalendar({ period, onChange, first, final }) {
  const last = period.start + period.months - 1
  const [view, setView] = useState({ year: yearOf(last), of: period })
  const dragFrom = useRef(null)

  // When the period is changed elsewhere, turn to the year it is in.
  if (view.of !== period) setView({ year: yearOf(last), of: period })
  const { year } = view

  const monthAt = (event) => {
    const button = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-month]')
    return button && event.currentTarget.contains(button) ? Number(button.dataset.month) : null
  }

  function press(event) {
    const month = monthAt(event)
    if (month === null || event.button !== 0) return
    dragFrom.current = month
    onChange(between(month, month))
  }

  function drag(event) {
    if (dragFrom.current === null) return
    if (event.buttons === 0) {
      dragFrom.current = null
      return
    }
    const month = monthAt(event)
    if (month === null) return
    const next = between(dragFrom.current, month)
    if (next.start !== period.start || next.months !== period.months) onChange(next)
  }

  function choose(event, month) {
    // A pointer has already chosen the month. This is for the keyboard and screen readers.
    if (event.detail !== 0) return
    onChange(event.shiftKey ? between(month < period.start ? last : period.start, month) : between(month, month))
  }

  const stop = () => {
    dragFrom.current = null
  }

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button
          type="button"
          className="square"
          aria-label="Previous year"
          disabled={year <= yearOf(first)}
          onClick={() => setView({ ...view, year: year - 1 })}
        >
          ‹
        </button>
        <h2 aria-live="polite">{yearName(year)}</h2>
        <button
          type="button"
          className="square"
          aria-label="Next year"
          disabled={year >= yearOf(final)}
          onClick={() => setView({ ...view, year: year + 1 })}
        >
          ›
        </button>
      </div>
      <div
        className="months"
        role="group"
        aria-label="Months. Drag across several to choose a period."
        onPointerDown={press}
        onPointerMove={drag}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        {MONTHS.map((name, i) => {
          const month = firstMonth(year) + i
          return (
            <button
              key={name}
              type="button"
              data-month={month}
              className={month < first || month > final ? 'outside' : ''}
              aria-label={monthName(month)}
              aria-pressed={month >= period.start && month <= last}
              onClick={(event) => choose(event, month)}
            >
              {name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
