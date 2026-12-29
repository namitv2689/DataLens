import { useState } from 'react'
import { addQuickExpense } from '../../api.js'
import { exactRupees } from '../../lib/format.js'
import { CATEGORIES, listed } from '../../lib/student.js'
import { useShared } from '../../state.js'

/** Reads "chai 20". The backend finds the amount and suggests the category. */
export function QuickExpense() {
  const { view, run } = useShared().student
  const friends = view.entries.friend.filter((one) => !one.done)
  const [text, setText] = useState('')
  const [category, setCategory] = useState('')
  const [sharedWith, setSharedWith] = useState([])
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const { said } = await run(addQuickExpense({ text, category: category || null, shared_with: sharedWith }))
      const share = said.shared_with.length ? ` Your share is ${exactRupees(said.amount / (1 + said.shared_with.length))}.` : ''
      setMessage({ text: `Added ${exactRupees(said.amount)} for ${said.name} to ${said.category}.${share}` })
      setText('')
      setSharedWith([])
      setCategory('')
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="quick">
        <input
          className="field"
          aria-label="Expense and amount"
          placeholder="chai 20"
          autoComplete="off"
          maxLength={120}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setMessage(null)
          }}
        />
        <select className="field" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">Suggest for me</option>
          {CATEGORIES.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
        <button className="button solid" disabled={busy || !text.trim()}>
          Add
        </button>
      </div>
      {friends.length > 0 && (
        <fieldset className="ticks">
          <legend className="sr-only">Split equally with</legend>
          <span className="muted">Split equally with</span>
          {friends.map(({ id, name }) => (
            <label key={id} className="tick">
              <input
                type="checkbox"
                checked={sharedWith.includes(id)}
                onChange={(event) => setSharedWith(event.target.checked ? [...sharedWith, id] : sharedWith.filter((one) => one !== id))}
              />
              {name}
            </label>
          ))}
        </fieldset>
      )}
      <p role="status" className={`form-note ${message?.problem ? 'problem' : 'muted'}`}>
        {message?.text ?? (sharedWith.length > 0 ? `Write the full amount. ${listed(friends.filter(({ id }) => sharedWith.includes(id)).map(({ name }) => name))} will owe you their share.` : '')}
      </p>
    </form>
  )
}
