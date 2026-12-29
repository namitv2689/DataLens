import { groupName } from '../lib/format.js'
import {
  currentYear,
  periodName,
  samePeriod,
  standardPeriods,
  yearName,
  yearsBetween,
} from '../lib/period.js'
import { useShared } from '../state.js'

const write = (period) => `${period.start}/${period.months}`

/** The reporting period as a menu. A period chosen on the calendar is added to the list. */
export function PeriodSelect({ id, className }) {
  const { period, setPeriod, ledger } = useShared()
  const years = ledger?.last ? yearsBetween(ledger.first, ledger.last) : [currentYear(), currentYear() - 1]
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

/** A menu of the segments or regions in the ledger. Its value is null for all of them. */
export function GroupSelect({ label, all, names, value, onChange, ...rest }) {
  return (
    <select
      aria-label={label}
      disabled={!names?.length}
      // The position is used, because records without a segment are grouped under an empty name.
      value={value === null ? 'all' : names.indexOf(value)}
      onChange={(event) => onChange(event.target.value === 'all' ? null : names[Number(event.target.value)])}
      {...rest}
    >
      <option value="all">{all}</option>
      {names?.map((name, i) => (
        <option key={name} value={i}>
          {groupName(name)}
        </option>
      ))}
    </select>
  )
}

/** The filter sentence: "Showing all segments in all regions for FY 2026-27". */
export function Filters({ withPeriod = true }) {
  const { ledger, segment, setSegment, region, setRegion, resetFilters } = useShared()
  const missing = [
    ledger && !ledger.segments.length && 'segments',
    ledger && !ledger.regions.length && 'regions',
  ].filter(Boolean)
  return (
    <div className="filters">
      <div className="sentence">
        <span>Showing</span>
        <GroupSelect
          label="Business segment"
          all="all segments"
          names={ledger?.segments}
          value={segment}
          onChange={setSegment}
        />
        <span>in</span>
        <GroupSelect label="Region" all="all regions" names={ledger?.regions} value={region} onChange={setRegion} />
        {withPeriod && (
          <>
            <span>for</span>
            <PeriodSelect />
          </>
        )}
        <button type="button" className="link" onClick={resetFilters}>
          Reset
        </button>
      </div>
      <span className="muted">
        {!ledger
          ? 'Segments and regions come from your ledger'
          : missing.length
            ? `This ledger has no ${missing.join(' or ')}`
            : ledger.name}
      </span>
    </div>
  )
}
