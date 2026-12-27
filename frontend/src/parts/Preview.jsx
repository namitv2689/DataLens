import { useEffect, useState } from 'react'
import { getRows } from '../api.js'
import { count, exactRupees, shortDate } from '../lib/format.js'
import { Button } from './Button.jsx'
import { Value } from './Empty.jsx'

const START = { page: 1, search: '', sort: null, descending: false, only_problems: false }

/** The records of a file, 50 at a time. `file` must have its columns; matches are optional. */
export function Preview({ file }) {
  const [view, setView] = useState(START)
  const [result, setResult] = useState(null)
  const [problem, setProblem] = useState('')

  // `file` is a new object after its columns are matched, so the rows are fetched again then.
  useEffect(() => {
    let latest = true
    const options = Object.fromEntries(Object.entries(view).filter(([, value]) => value !== null))
    // Waits for a short pause in typing, so that each letter doesn't start a search.
    const timer = setTimeout(async () => {
      try {
        const rows = await getRows(file.id, options)
        if (latest) {
          setResult(rows)
          setProblem('')
        }
      } catch (error) {
        if (latest) setProblem(error.message)
      }
    }, 200)
    return () => {
      latest = false
      clearTimeout(timer)
    }
  }, [file, view])

  const { date, amount } = file.matches ?? {}

  // First click sorts upwards, the second downwards, the third returns to the file's order.
  function sortBy(i) {
    const next =
      view.sort !== i ? [i, false] : view.descending ? [null, false] : [i, true]
    setView({ ...view, page: 1, sort: next[0], descending: next[1] })
  }

  function show(row, i) {
    if (i === amount && row.amount !== null) return exactRupees(row.amount)
    if (i === date && row.date) return shortDate(row.date)
    return row.cells[i] || null
  }

  return (
    <>
      <div className="preview-tools">
        <input
          type="search"
          className="field"
          aria-label="Search the records"
          placeholder="Search the records"
          value={view.search}
          onChange={(event) => setView({ ...view, page: 1, search: event.target.value })}
        />
        {file.matches && (
          <label>
            <input
              type="checkbox"
              checked={view.only_problems}
              onChange={(event) => setView({ ...view, page: 1, only_problems: event.target.checked })}
            />
            Only records with a highlighted cell
          </label>
        )}
      </div>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <div className="scroll" role="region" aria-label="Data preview" tabIndex={0}>
        <table className="preview">
          <thead>
            <tr>
              <th scope="col">Row</th>
              {file.columns.map(({ name }, i) => (
                <th
                  key={name}
                  scope="col"
                  className={i === amount ? 'number' : ''}
                  aria-sort={view.sort === i ? (view.descending ? 'descending' : 'ascending') : undefined}
                >
                  <button type="button" className="sort" onClick={() => sortBy(i)}>
                    {name}
                    <span aria-hidden="true">{view.sort === i ? (view.descending ? ' ↓' : ' ↑') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result?.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="muted">
                  {row.row_number}
                </th>
                {file.columns.map(({ name }, i) => {
                  const unread = row.problems.includes(i)
                  return (
                    <td key={name} className={`${i === amount ? 'number' : ''} ${unread ? 'unread' : ''}`}>
                      <Value>{show(row, i)}</Value>
                      {unread && <small>{row.cells[i] ? 'Can’t be read' : 'Missing'}</small>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result?.total === 0 && <p className="empty-row">No records match.</p>}
      {result && (
        <div className="pages">
          <span className="muted" role="status">
            {`${count(result.total)} ${result.total === 1 ? 'record' : 'records'}, page ${count(result.page)} of ${count(result.pages)}`}
          </span>
          <div className="actions">
            <Button disabled={result.page <= 1} onClick={() => setView({ ...view, page: result.page - 1 })}>
              Previous
            </Button>
            <Button
              disabled={result.page >= result.pages}
              onClick={() => setView({ ...view, page: result.page + 1 })}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
