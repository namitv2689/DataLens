import { useState } from 'react'

/** A question box with a few examples. `answer` turns a question into something to show. */
export function AskBar({ examples, hint, answer }) {
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState(null)

  function ask(text) {
    if (text.trim()) setReply(answer(text.trim()))
  }

  return (
    <div className="ask">
      <div className="reply" aria-live="polite">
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
        />
        <button>Ask</button>
      </form>
    </div>
  )
}
