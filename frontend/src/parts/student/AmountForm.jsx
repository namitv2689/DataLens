import { useId, useState } from 'react'
import { readAmount } from '../../lib/student.js'
import { useShared } from '../../state.js'

/** One amount and one button, such as "Money I have now". send(amount) returns the request. */
export function AmountForm({ label, button, value, send, done, look = 'solid', children }) {
  const { student } = useShared()
  const id = useId()
  const [text, setText] = useState(value ? String(value) : '')
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const amount = readAmount(text)
    if (amount === null || amount < 0) return setMessage({ problem: true, text: 'Enter an amount, such as 500.' })
    setBusy(true)
    setMessage(null)
    try {
      await student.run(send(amount))
      setMessage(done ? { text: done } : null)
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="amount-form" onSubmit={submit}>
      <label htmlFor={id}>{label}</label>
      <input id={id} className="field" inputMode="decimal" autoComplete="off" placeholder="₹" value={text} onChange={(event) => setText(event.target.value)} />
      {children}
      <button className={`button ${look}`} disabled={busy || text.trim() === ''}>
        {button}
      </button>
      <span role="status" className={message?.problem ? 'problem' : 'muted'}>
        {message?.text}
      </span>
    </form>
  )
}
