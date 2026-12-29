import { count } from '../lib/format.js'
import { monthName, periodName, wholeYear, yearOf } from '../lib/period.js'
import { useShared } from '../state.js'
import { Button } from './Button.jsx'

/** Stands in for a figure that does not exist. Shows the figure when there is one. */
export function Value({ children }) {
  if (children !== null && children !== undefined) return children
  return (
    <span className="no-value">
      <span aria-hidden="true">–</span>
      <span className="sr-only">Not available</span>
    </span>
  )
}

/**
 * The message at the top of a screen: what to do first when there is nothing to show,
 * and otherwise what to know about the figures. `result` comes from useResult().
 */
export function NoData({ children, result, notes, empty }) {
  const { status, file, ledger, problem, period, setPeriod, resetFilters, refreshLedger } = useShared()
  if (status === 'loading') return <p className="no-data muted" role="status">Opening your ledger…</p>
  if (status === 'error' || result?.problem) {
    return (
      <div className="no-data" role="alert">
        <p>
          <strong>The figures couldn’t be loaded</strong>
          {result?.problem || problem}
        </p>
        <Button look="solid" onClick={() => (status === 'error' ? refreshLedger() : window.location.reload())}>
          Try again
        </Button>
      </div>
    )
  }
  if (status !== 'ready') {
    return (
      <div className="no-data">
        <p>
          <strong>{file ? `${file.name} isn’t ready yet` : 'No data yet'}</strong>
          {file ? 'Confirm which column is which, and this screen fills in.' : children}
        </p>
        <Button to="/data-import" look="solid">
          {file ? 'Confirm the columns' : 'Import a ledger'}
        </Button>
      </div>
    )
  }
  if (ledger.first === null) {
    return (
      <div className="no-data">
        <p>
          <strong>No figures could be worked out from this ledger</strong>
          {ledger.unknown_accounts.length > 0
            ? 'DataLens doesn’t recognise its accounts. Say what each one is on Data import.'
            : 'No record has a date, an account and an amount that DataLens can read. Data quality shows why.'}
        </p>
        <Button to={ledger.unknown_accounts.length > 0 ? '/data-import' : '/data-quality'} look="solid">
          {ledger.unknown_accounts.length > 0 ? 'Sort the accounts' : 'Review the problems'}
        </Button>
      </div>
    )
  }
  if (empty) {
    const outside = period.start > ledger.last || period.start + period.months <= ledger.first
    return (
      <div className="no-data">
        <p>
          <strong>{`No entries in ${periodName(period)}`}</strong>
          {outside
            ? `This ledger runs from ${monthName(ledger.first)} to ${monthName(ledger.last)}.`
            : 'Nothing matches the period, segment and region you chose.'}
        </p>
        <Button look="solid" onClick={() => (outside ? setPeriod(ledger.period ?? wholeYear(yearOf(ledger.last))) : resetFilters())}>
          {outside ? 'Show the latest period' : 'Show everything'}
        </Button>
      </div>
    )
  }
  if (!notes?.length) return null
  return (
    <details className="notes">
      <summary>{`${count(notes.length)} ${notes.length === 1 ? 'thing' : 'things'} to know about these figures`}</summary>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      {ledger.unknown_accounts.length > 0 && <Button to="/data-import">Sort the accounts</Button>}
    </details>
  )
}

/** The message inside one panel. */
export function EmptyPanel({ title = 'No data yet', children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}
