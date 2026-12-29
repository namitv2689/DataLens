import { useState } from 'react'
import { writeSummary } from '../api.js'
import { useShared } from '../state.js'
import { Button } from './Button.jsx'
import { EmptyPanel } from './Empty.jsx'

/** The main changes in plain words, worked out from the figures. AI can add a summary when it is set up. */
export function Observations({ result }) {
  const { session, ledger, query } = useShared()
  const [summary, setSummary] = useState({ query: '' })
  const mine = summary.query === query ? summary : {}

  if (!result?.observations.length) {
    return <EmptyPanel title={result ? 'Nothing to describe' : undefined}>The main changes in the period are described here in plain words.</EmptyPanel>
  }

  async function write() {
    setSummary({ query, busy: true })
    const next = await writeSummary(ledger.id, query).catch((error) => ({ problem: error.message }))
    setSummary((old) => (old.query === query ? { query, ...next } : old))
  }

  return (
    <>
      <ul className="observations">
        {result.observations.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {session.ai && (
        <div className="ai-summary">
          <div aria-live="polite">
            {mine.text && (
              <>
                <h3>Summary written by AI</h3>
                {mine.text.split(/\n+/).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p className="muted">Check it against the figures before you share it.</p>
              </>
            )}
            {mine.problem && <p className="problem">{mine.problem}</p>}
          </div>
          <Button disabled={mine.busy} onClick={write}>
            {mine.busy ? 'Writing…' : mine.text ? 'Write it again' : 'Write a summary with AI'}
          </Button>
          <p className="muted">Sends the totals on this page, not your ledger entries, to the Claude AI service.</p>
        </div>
      )}
    </>
  )
}
