import {
  currentYear,
  periodName,
  samePeriod,
  standardPeriods,
  wholeYear,
  yearName,
} from '../lib/period.js'
import { useShared } from '../state.js'

const write = (period) => `${period.start}/${period.months}`

/** The reporting period as a menu. A period chosen on the calendar is added to the list. */
export function PeriodSelect({ id, className }) {
  const { period, setPeriod } = useShared()
  const years = [currentYear(), currentYear() - 1]
  const listed = years.some((year) => standardPeriods(year).some((p) => samePeriod(p, period)))
  return (
    <select
      id={id}
      className={className}
      aria-label={id ? undefined : 'Reporting period'}
      value={write(period)}
      onChange={(event) => {
        const [start, months] = event.target.value.split('/').map(Number)
        setPeriod({ start, months })
      }}
    >
      {!listed && <option value={write(period)}>{periodName(period)}</option>}
      {years.map((year) => (
        <optgroup key={year} label={yearName(year)}>
          {standardPeriods(year).map((p) => (
            <option key={p.name} value={write(p)}>
              {p.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

/**
 * The filter sentence: "Showing all segments in all regions for FY 2026-27".
 * Segments and regions are read from the ledger, so their menus stay closed until there is one.
 */
export function Filters({ withPeriod = true }) {
  const { setPeriod } = useShared()
  return (
    <div className="filters">
      <div className="sentence">
        <span>Showing</span>
        <select aria-label="Business segment" aria-describedby="filters-note" disabled>
          <option>all segments</option>
        </select>
        <span>in</span>
        <select aria-label="Region" aria-describedby="filters-note" disabled>
          <option>all regions</option>
        </select>
        {withPeriod && (
          <>
            <span>for</span>
            <PeriodSelect />
            <button type="button" className="link" onClick={() => setPeriod(wholeYear(currentYear()))}>
              Reset
            </button>
          </>
        )}
      </div>
      <span className="muted" id="filters-note">
        Segments and regions come from your ledger
      </span>
    </div>
  )
}
