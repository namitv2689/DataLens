import { useState } from 'react'
import { saveMatches } from '../api.js'
import { FIELDS } from '../lib/matches.js'
import { Button } from './Button.jsx'

/** Five menus that say which column is which. Starts from the saved matches, or the suggested ones. */
export function ColumnMatcher({ file, onSaved }) {
  const [chosen, setChosen] = useState(file.matches ?? file.suggested)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setMessage(null)
    try {
      onSaved(await saveMatches(file.id, chosen))
      setMessage({ text: 'Columns confirmed.' })
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="matches">
        {FIELDS.map(({ id, name, required }) => (
          <label key={id}>
            {name}
            {!required && <span className="muted"> (optional)</span>}
            <select
              className="field"
              value={chosen[id] ?? ''}
              onChange={(event) => {
                const { value } = event.target
                setChosen({ ...chosen, [id]: value === '' ? undefined : Number(value) })
                setMessage(null)
              }}
            >
              <option value="">{required ? 'Choose a column' : 'Not in this file'}</option>
              {file.columns.map((column, i) => (
                <option key={column.name} value={i}>
                  {column.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="actions">
        <Button look="solid" disabled={busy} onClick={save}>
          {busy ? 'Reading the records…' : 'Confirm columns'}
        </Button>
        <span role="status" className={message?.problem ? 'problem' : 'muted'}>
          {message?.text}
        </span>
      </div>
    </>
  )
}
