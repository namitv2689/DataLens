import { useEffect, useRef } from 'react'
import { FIGURES } from '../lib/figures.js'
import { periodName } from '../lib/period.js'
import { Button } from './Button.jsx'
import { Value } from './Empty.jsx'

/** Slides in beside any screen and shows what is behind one figure. */
export function ExplainPanel({ figure, period, onClose }) {
  const closeButton = useRef(null)
  const { name, meaning, steps } = FIGURES[figure]

  useEffect(() => {
    closeButton.current.focus({ preventScroll: true })
  }, [figure])

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside className="explain" aria-labelledby="explain-title">
      <div className="explain-head">
        <span className="muted">Explain this figure</span>
        <button type="button" className="button line" ref={closeButton} onClick={onClose}>
          Close
        </button>
      </div>
      <h2 id="explain-title">{name}</h2>
      <div className="figure">
        <Value />
      </div>
      <p className="muted">{periodName(period)}, all segments, all regions</p>

      <h3>Meaning</h3>
      <p>{meaning}</p>

      <h3>Calculation</h3>
      {steps.length === 0 ? (
        <p>A direct total of the matching ledger entries. No formula is applied.</p>
      ) : (
        <ul className="steps">
          {[...steps, ['=', name]].map(([sign, line], i) => (
            <li key={`${i}-${line}`}>
              <span>{sign}</span>
              <span>{line}</span>
              {line !== '100' && <Value />}
            </li>
          ))}
        </ul>
      )}

      <h3>Data fixes behind it</h3>
      <p>Any corrections made to these entries, such as duplicates removed, will be listed here.</p>

      <h3>Ledger entries</h3>
      <p>The exact entries that add up to this figure will be listed here.</p>
      <Button to="/data-import" look="solid">
        Import a ledger
      </Button>
    </aside>
  )
}
