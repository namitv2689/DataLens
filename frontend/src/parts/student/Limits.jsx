import { useState } from 'react'
import { saveStudentSettings } from '../../api.js'
import { rupees } from '../../lib/format.js'
import { CATEGORIES, readAmount } from '../../lib/student.js'
import { useShared } from '../../state.js'
import { Button } from '../Button.jsx'

/** This month's spending in each category, against the limits the student set. */
export function Limits() {
  const { view, run } = useShared().student
  const { spent, settings } = view
  const [typed, setTyped] = useState(null) // the limits being changed
  const [problem, setProblem] = useState('')
  const most = Math.max(1, ...Object.values(spent))

  async function save(event) {
    event.preventDefault()
    const limits = {}
    for (const [category, text] of Object.entries(typed)) if (text.trim()) limits[category] = readAmount(text) ?? text
    try {
      await run(saveStudentSettings({ limits }))
      setTyped(null)
      setProblem('')
    } catch (error) {
      setProblem(error.message)
    }
  }

  if (typed) {
    return (
      <form className="entry-form" onSubmit={save}>
        {CATEGORIES.map((category) => (
          <div key={category}>
            <label htmlFor={`limit-${category}`}>{category}</label>
            <input
              id={`limit-${category}`}
              className="field"
              inputMode="decimal"
              autoComplete="off"
              placeholder="No limit"
              value={typed[category]}
              onChange={(event) => setTyped({ ...typed, [category]: event.target.value })}
            />
          </div>
        ))}
        <div className="actions">
          <button className="button solid">Save limits</button>
          <Button onClick={() => setTyped(null)}>Cancel</Button>
        </div>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
      </form>
    )
  }
  return (
    <>
      <ul className="limits">
        {CATEGORIES.map((category) => {
          const amount = spent[category] ?? 0
          const limit = settings.limits[category]
          const over = limit !== undefined && amount > limit
          // Without a limit, the bar compares the category with the largest one.
          const share = limit === undefined ? amount / most : limit === 0 ? Number(amount > 0) : amount / limit
          return (
            <li key={category}>
              <span>{category}</span>
              <span className="track">
                <span className={over ? 'loss' : ''} style={{ width: `${Math.min(100, 100 * share)}%` }} />
              </span>
              <span className={over ? 'loss' : ''}>{limit === undefined ? rupees(amount) : `${rupees(amount)} of ${rupees(limit)}`}</span>
            </li>
          )
        })}
      </ul>
      <Button
        className="add-entry"
        onClick={() => setTyped(Object.fromEntries(CATEGORIES.map((category) => [category, String(settings.limits[category] ?? '')])))}
      >
        {Object.keys(settings.limits).length ? 'Change limits' : 'Set limits'}
      </Button>
    </>
  )
}
