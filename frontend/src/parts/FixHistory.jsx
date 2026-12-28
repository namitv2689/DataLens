import { useState } from 'react'
import { undoFix } from '../api.js'
import { count } from '../lib/format.js'
import { fieldName, fixSummary, problemName, showSaved } from '../lib/quality.js'
import { Button } from './Button.jsx'

const time = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function example(fix, { row_number: row, field, old_value: old, new_value: next }) {
  if (next === null) return `Row ${count(row)}${field ? `, ${fieldName(field)}` : ''}`
  // Both could read 03-04-2026 after a conversion, so the old one stays as it was typed.
  const before = field === 'date' ? old || 'Empty' : showSaved(field, old)
  return `Row ${count(row)}, ${fieldName(field)}: ${before} → ${showSaved(field, next)}`
}

/** Every decision, the latest first, each with its own Undo. */
export function FixHistory({ fileId, fixes, onUndone }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function undo(id) {
    setBusy(true)
    setProblem('')
    try {
      onUndone(await undoFix(fileId, id))
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ul className="history">
        {fixes.map((fix) => (
          <li key={fix.id} className={fix.undone_at ? 'undone' : ''}>
            <div>
              <strong>{fixSummary(fix)}</strong>
              <p className="muted">{`${problemName(fix.problem)}, ${time(fix.made_at)}`}</p>
              {fix.examples.map((cell) => (
                <p key={`${cell.row_number}-${cell.field}`}>{example(fix, cell)}</p>
              ))}
              {fix.cells > fix.examples.length && (
                <p className="muted">{`and ${count(fix.cells - fix.examples.length)} more`}</p>
              )}
            </div>
            {fix.undone_at ? (
              <span className="muted">{`Undone ${time(fix.undone_at)}`}</span>
            ) : (
              <Button
                disabled={busy}
                aria-label={`Undo: ${fixSummary(fix)}, ${problemName(fix.problem)}`}
                onClick={() => undo(fix.id)}
              >
                Undo
              </Button>
            )}
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </>
  )
}
