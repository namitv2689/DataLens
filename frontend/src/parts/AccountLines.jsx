import { useState } from 'react'
import { saveAccounts } from '../api.js'
import { count } from '../lib/format.js'
import { Button } from './Button.jsx'

/** Says which line of the profit and loss statement each account in the ledger belongs to. */
export function AccountLines({ fileId, accounts, lines, onSaved }) {
  const [chosen, setChosen] = useState({})
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  // Accounts that DataLens doesn't know come first, and stay in place while they are being sorted.
  const ordered = [...accounts].sort((a, b) => Boolean(a.line) - Boolean(b.line))

  async function save() {
    setBusy(true)
    setMessage(null)
    try {
      onSaved(await saveAccounts(fileId, chosen))
      setChosen({})
      setMessage({ text: 'Saved. Every figure now uses these lines.' })
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ul className="account-lines">
        {ordered.map(({ account, records, line }) => (
          <li key={account} className={line ? '' : 'unsorted'}>
            <label>
              <span>
                <strong>{account}</strong>
                <span className="muted">{`${count(records)} ${records === 1 ? 'record' : 'records'}`}</span>
              </span>
              <select
                className="field"
                value={chosen[account] ?? line ?? ''}
                onChange={(event) => {
                  setChosen({ ...chosen, [account]: event.target.value })
                  setMessage(null)
                }}
              >
                {!line && (
                  <option value="" disabled>
                    Choose a line
                  </option>
                )}
                {Object.entries(lines).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <div className="actions">
        <Button look="solid" disabled={busy || Object.keys(chosen).length === 0} onClick={save}>
          Save the lines
        </Button>
        <span role="status" className={message?.problem ? 'problem' : 'muted'}>
          {message?.text}
        </span>
      </div>
    </>
  )
}
