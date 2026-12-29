import { useState } from 'react'
import { addPayments, readStatement } from '../../api.js'
import { checkFile } from '../../lib/file.js'
import { exactRupees, shortDate } from '../../lib/format.js'
import { CATEGORIES, several } from '../../lib/student.js'
import { useShared } from '../../state.js'
import { Button } from '../Button.jsx'

/** Reads a bank or UPI statement, and lets the student choose what to add before anything is saved. */
export function StatementUpload() {
  const { run } = useShared().student
  const [found, setFound] = useState(null) // { name, payments, skipped, unsure }
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function choose(file) {
    if (!file) return
    const problem = checkFile(file)
    if (problem) return setMessage({ problem: true, text: problem })
    setBusy(true)
    setMessage({ text: `Reading ${file.name}…` })
    try {
      const read = await readStatement(file)
      setFound({ ...read, name: file.name, payments: read.payments.map((one) => ({ ...one, chosen: !one.already && !one.future })) })
      setMessage(null)
    } catch (error) {
      setFound(null)
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  const change = (i, part) => setFound({ ...found, payments: found.payments.with(i, { ...found.payments[i], ...part }) })
  const chosen = found?.payments.filter((one) => one.chosen) ?? []

  async function save() {
    setBusy(true)
    try {
      const { said } = await run(
        addPayments(chosen.map(({ name, date, amount, into, category }) => ({ name, date, amount, into, category: category ?? 'Other' }))),
      )
      setFound(null)
      setMessage({ text: `Added ${several(said, 'payment')}.` })
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="actions">
        <label className={`button line file-button ${busy ? 'busy' : ''}`}>
          Upload a bank or UPI statement
          <input
            type="file"
            className="sr-only"
            accept=".csv,.xlsx"
            disabled={busy}
            onChange={(event) => {
              choose(event.target.files[0])
              event.target.value = ''
            }}
          />
        </label>
        <span className="muted">CSV or Excel. No bank login needed.</span>
        <span role="status" className={message?.problem ? 'problem' : 'muted'}>
          {message?.text}
        </span>
      </div>
      {found && (
        <div className="statement">
          <h3>{`${several(found.payments.length, 'payment')} in ${found.name}`}</h3>
          <p className="muted">
            {[
              'Nothing is saved yet. Untick what you don’t want.',
              found.payments.some((one) => one.already) && 'Payments with the same date and amount as one you already have are not ticked.',
              found.payments.some((one) => one.future) && 'Payments with a future date can’t be added.',
              found.unsure && 'This file doesn’t say which way the money went, so check each one.',
              found.skipped > 0 && `${several(found.skipped, 'row')} had no date or amount that could be read.`,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          <div className="scroll" role="region" aria-label="Payments in the statement" tabIndex={0}>
            <table style={{ minWidth: 620 }}>
              <thead>
                <tr>
                  <th scope="col">Add</th>
                  <th scope="col">Date</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Kind</th>
                  <th scope="col" className="number">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {found.payments.map((one, i) => (
                  <tr key={i}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Add ${one.name}`}
                        checked={one.chosen}
                        disabled={one.future}
                        onChange={(event) => change(i, { chosen: event.target.checked })}
                      />
                    </td>
                    <td>{shortDate(one.date)}</td>
                    <th scope="row">{one.name}</th>
                    <td>
                      <select
                        className="field"
                        aria-label={`Kind of ${one.name}`}
                        value={one.into ? 'into' : (one.category ?? 'Other')}
                        onChange={(event) =>
                          change(i, event.target.value === 'into' ? { into: true } : { into: false, category: event.target.value })
                        }
                      >
                        <option value="into">Money in</option>
                        {CATEGORIES.map((category) => (
                          <option key={category}>{category}</option>
                        ))}
                      </select>
                    </td>
                    <td className="number">{exactRupees(one.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <Button look="solid" disabled={busy || chosen.length === 0} onClick={save}>
              {`Add ${several(chosen.length, 'payment')}`}
            </Button>
            <Button onClick={() => setFound(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </>
  )
}
