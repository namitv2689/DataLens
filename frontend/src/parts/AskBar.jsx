import { useEffect, useRef, useState } from 'react'

/** A question box with a few examples. `answer` turns a question into something to show, or fails. */
export function AskBar({ examples, hint, answer }) {
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState(null)
  const [busy, setBusy] = useState(false)
  const turn = useRef(0)
  const box = useRef(null)

  async function ask(text) {
    if (!text.trim()) return
    const mine = ++turn.current
    setBusy(true)
    const next = await answer(text.trim()).catch((error) => <span className="problem">{error.message}</span>)
    if (mine !== turn.current) return
    setReply(<div key={mine}>{next}</div>)
    setBusy(false)
  }

  useEffect(() => {
    box.current.scrollTop = 0
  }, [reply])

  return (
    <div className="ask">
      <div className="reply" aria-live="polite" aria-busy={busy} ref={box}>
        {reply ?? hint}
      </div>
      <div className="examples">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setQuestion(example)
              ask(example)
            }}
          >
            {example}
          </button>
        ))}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          ask(question)
        }}
      >
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          aria-label="Ask about the figures"
          placeholder="Ask a question"
          autoComplete="off"
          maxLength={300}
        />
        <button>Ask</button>
      </form>
    </div>
  )
}
