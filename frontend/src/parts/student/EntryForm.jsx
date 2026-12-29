import { useId, useState } from 'react'
import { addEntry, removeEntry, saveEntry } from '../../api.js'
import { FORMS, firstValues, toEntry } from '../../lib/studentForms.js'
import { useShared } from '../../state.js'
import { Button } from '../Button.jsx'

/**
 * Adds or changes one entry of any kind. The boxes come from studentForms.js.
 * `entry` is the saved one, or the values a new one starts with when it has no id.
 */
export function EntryForm({ kind, entry, onClose }) {
  const { student } = useShared()
  const { view, run } = student
  const id = useId()
  const lists = {
    products: view.entries.product?.filter((one) => !one.done && !one.idea && (kind !== 'batch' || one.stocked)).map((one) => [one.id, one.name]),
    friends: view.entries.friend.filter((one) => !one.done || entry?.shared_with?.includes(one.id)).map((one) => [one.id, one.name]),
  }
  const [values, setValues] = useState(() => firstValues(kind, entry, view.today, lists))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key, value) => setValues((old) => ({ ...old, [key]: value }))

  async function send(request) {
    setBusy(true)
    setProblem('')
    try {
      await run(request)
      onClose()
    } catch (error) {
      setProblem(error.message)
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const typed = toEntry(kind, values)
    send(entry?.id ? saveEntry(kind, entry.id, typed) : addEntry(kind, typed))
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      {FORMS[kind]
        .filter(({ when }) => !when || when(values))
        .map(({ key, label, type, hint, optional, options, empty, past }, i) => {
          const box = `${id}-${key}`
          if (type === 'friends') {
            return lists.friends.length === 0 ? null : (
              <fieldset key={key}>
                <legend>{label}</legend>
                {lists.friends.map(([friend, name]) => (
                  <label key={friend} className="tick">
                    <input
                      type="checkbox"
                      checked={values[key].includes(friend)}
                      onChange={(event) =>
                        set(key, event.target.checked ? [...values[key], friend] : values[key].filter((one) => one !== friend))
                      }
                    />
                    {name}
                  </label>
                ))}
              </fieldset>
            )
          }
          if (type === 'tick') {
            return (
              <label key={key} className="tick">
                <input type="checkbox" checked={values[key]} onChange={(event) => set(key, event.target.checked)} />
                {label}
              </label>
            )
          }
          return (
            <div key={key}>
              <label htmlFor={box}>
                {label}
                {(optional || empty !== undefined) && <span className="muted"> (optional)</span>}
              </label>
              {type === 'choice' ? (
                <select id={box} className="field" value={values[key]} onChange={(event) => set(key, event.target.value)}>
                  {(Array.isArray(options) ? options : lists[options]).map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={box}
                  className="field"
                  type={type === 'date' ? 'date' : 'text'}
                  inputMode={type === 'money' || type === 'number' ? 'decimal' : undefined}
                  max={type === 'date' && past ? view.today : undefined}
                  maxLength={type === 'date' ? undefined : 80}
                  placeholder={hint}
                  autoComplete="off"
                  autoFocus={i === 0}
                  required={!optional && empty === undefined}
                  value={values[key]}
                  onChange={(event) => set(key, event.target.value)}
                />
              )}
            </div>
          )
        })}
      <div className="actions">
        <button className="button solid" disabled={busy}>
          Save
        </button>
        <Button onClick={onClose}>Cancel</Button>
        {entry?.id && (
          <Button className="remove" disabled={busy} onClick={() => send(removeEntry(kind, entry.id))}>
            Remove
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </form>
  )
}
