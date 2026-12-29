import { useState } from 'react'
import { useShared } from '../../state.js'
import { Button } from '../Button.jsx'
import { EntryForm } from './EntryForm.jsx'

/**
 * A list a student fills in: rows to read, a form to add one, and the same form to change one.
 * describe(entry) returns { name, about, amount, action?: { name, run, disabled? } }.
 * `last` is shown below the rows, such as a total. `add` is the text of the button, and empty hides it.
 */
export function EntryList({ kind, entries, describe, add, empty, last, start, addDisabled }) {
  const [editing, setEditing] = useState(null) // an entry's id, or "new"
  const close = () => setEditing(null)
  return (
    <>
      <ul className="entry-list">
        {entries.map((entry) => {
          if (editing === entry.id) {
            return (
              <li key={entry.id}>
                <EntryForm kind={kind} entry={entry} onClose={close} />
              </li>
            )
          }
          const { name, about, amount, action } = describe(entry)
          return (
            <li key={entry.id}>
              <span>
                {name}
                {about && <small>{about}</small>}
              </span>
              <b>{amount}</b>
              <span className="row-actions">
                {action && <Act {...action} about={name} />}
                <Button aria-label={`Edit ${name}`} onClick={() => setEditing(entry.id)}>
                  Edit
                </Button>
              </span>
            </li>
          )
        })}
        {entries.length === 0 && editing !== 'new' && <li className="muted">{empty}</li>}
        {entries.length > 0 && last}
      </ul>
      {editing === 'new' ? (
        <EntryForm kind={kind} entry={start} onClose={close} />
      ) : (
        add && (
          <Button className="add-entry" disabled={addDisabled} onClick={() => setEditing('new')}>
            {add}
          </Button>
        )
      )}
    </>
  )
}

/** A button that sends one change. `run` returns the request. */
export function Act({ name, run, about, look, disabled }) {
  const { student } = useShared()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  async function press() {
    setBusy(true)
    setProblem('')
    try {
      await student.run(run())
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button look={look} disabled={busy || disabled} onClick={press} aria-label={about && `${name}: ${about}`}>
        {name}
      </Button>
      {problem && (
        <span role="alert" className="problem">
          {problem}
        </span>
      )}
    </>
  )
}
