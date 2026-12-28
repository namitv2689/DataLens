import { useEffect, useState } from 'react'
import { getProblemCells, saveFix } from '../api.js'
import { count } from '../lib/format.js'
import { actionName, cellNote, fieldName, showField } from '../lib/quality.js'
import { Button } from './Button.jsx'
import { Value } from './Empty.jsx'

const keyOf = (cell) => `${cell.row}-${cell.field}`

/**
 * The records that have one problem, with a choice of fixes. `overview` is the whole answer from
 * the backend, and onFixed receives the next one.
 */
export function ProblemReview({ fileId, problem, overview, onFixed }) {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [chosen, setChosen] = useState(new Map())
  const [all, setAll] = useState(false)
  const [correcting, setCorrecting] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  // `overview` is a new object after every fix, so the list is fetched again then.
  useEffect(() => {
    let latest = true
    getProblemCells(fileId, problem.id, page).then(
      (found) => latest && setResult(found),
      (error) => latest && setMessage(error.message),
    )
    return () => {
      latest = false
    }
  }, [fileId, problem.id, page, overview])

  if (!result) return <p className={message ? 'problem' : 'muted'}>{message || 'Finding the records…'}</p>

  const { actions } = overview.problems[problem.id]
  const fields = Object.keys(overview.missing)
  const total = all ? result.total : chosen.size
  // Selecting everything can include cells on other pages, whose columns aren't known here.
  const cells = all ? result.cells : [...chosen.values()]
  const columns = [...new Set(cells.map((cell) => cell.field))]
  const oneColumn = columns.length === 1 && (!all || result.pages === 1 || problem.id === 'unusual')
  const blocked = problem.id === 'date_formats' && !overview.can_convert

  function choose(next, everything = false) {
    setChosen(next)
    setAll(everything)
    setCorrecting(false)
    setValue('')
    setMessage('')
  }

  function toggle(cell) {
    const next = new Map(all ? result.cells.map((c) => [keyOf(c), c]) : chosen)
    if (!next.delete(keyOf(cell))) next.set(keyOf(cell), cell)
    choose(next)
  }

  async function run(action) {
    setBusy(true)
    setMessage('')
    try {
      const chosenCells = all ? null : cells.map(({ row, field }) => ({ row, field }))
      const next = await saveFix(fileId, { problem: problem.id, action, cells: chosenCells, value })
      choose(new Map())
      onFixed(next)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="review">
      <div className="scroll" role="region" aria-label={`${problem.name}: records`} tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label={`Select all ${count(result.total)}`}
                  checked={all}
                  onChange={() => choose(new Map(), !all)}
                />
              </th>
              <th scope="col">Row</th>
              {fields.map((field) => (
                <th key={field} scope="col" className={field === 'amount' ? 'number' : ''}>
                  {fieldName(field)}
                </th>
              ))}
              <th scope="col">Problem</th>
            </tr>
          </thead>
          <tbody>
            {result.cells.map((cell) => (
              <tr key={keyOf(cell)}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Select row ${cell.row_number}${cell.field ? `, ${fieldName(cell.field)}` : ''}`}
                    checked={all || chosen.has(keyOf(cell))}
                    onChange={() => toggle(cell)}
                  />
                </td>
                <th scope="row" className="muted">
                  {cell.row_number}
                </th>
                {fields.map((field) => (
                  <td
                    key={field}
                    className={`${field === 'amount' ? 'number' : ''} ${field === cell.field ? 'marked' : ''}`}
                  >
                    <Value>
                      {problem.id === 'date_formats' && field === 'date'
                        ? cell.texts.date
                        : showField(field, cell.texts[field], cell.values[field])}
                    </Value>
                  </td>
                ))}
                <td>{cellNote(cell)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.pages > 1 && (
        <div className="pages">
          <span className="muted">{`Page ${count(result.page)} of ${count(result.pages)}`}</span>
          <div className="actions">
            <Button disabled={result.page <= 1} onClick={() => setPage(result.page - 1)}>
              Previous
            </Button>
            <Button disabled={result.page >= result.pages} onClick={() => setPage(result.page + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}
      <div className="actions">
        <span role="status">{total ? `${count(total)} selected` : 'Select the records to treat.'}</span>
        {actions.map((action) => (
          <Button
            key={action}
            disabled={busy || !total || (action === 'correct' && !oneColumn) || (action === 'convert' && blocked)}
            aria-expanded={action === 'correct' ? correcting : undefined}
            onClick={() => (action === 'correct' ? setCorrecting(!correcting) : run(action))}
          >
            {actionName(action, problem.id)}
          </Button>
        ))}
      </div>
      {total > 0 && actions.includes('correct') && !oneColumn && (
        <p className="muted">To correct values, select cells from one column only.</p>
      )}
      {blocked && (
        <p className="muted">
          These dates can be converted once read_date in backend/dates.py is written. You can still keep them as they are.
        </p>
      )}
      {correcting && oneColumn && (
        <form
          className="correct"
          onSubmit={(event) => {
            event.preventDefault()
            run('correct')
          }}
        >
          <label>
            {`Correct ${fieldName(columns[0]).toLowerCase()}`}
            <input
              className="field"
              type={columns[0] === 'date' ? 'date' : 'text'}
              inputMode={columns[0] === 'amount' ? 'decimal' : undefined}
              required
              autoFocus
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <button type="submit" className="button solid" disabled={busy}>
            {total === 1 ? 'Save' : `Save for all ${count(total)}`}
          </button>
        </form>
      )}
      {message && (
        <p role="alert" className="problem">
          {message}
        </p>
      )}
    </div>
  )
}
