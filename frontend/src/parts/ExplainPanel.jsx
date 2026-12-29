import { useEffect, useRef, useState } from 'react'
import { FIGURES, inUse, writeFigure } from '../lib/figures.js'
import { count, exactRupees, groupName, shortDate } from '../lib/format.js'
import { periodName, yearBefore } from '../lib/period.js'
import { fixSummary, problemName } from '../lib/quality.js'
import { queryOf, scopeName, useResult, useShared } from '../state.js'
import { Button } from './Button.jsx'
import { Change } from './Change.jsx'
import { Value } from './Empty.jsx'

/** Slides in beside any screen and shows what is behind one figure: its formula, fixes and entries. */
export function ExplainPanel({ figure, part, onClose }) {
  const { ledger, scope: chosen, openFigure } = useShared()
  const scope = { ...chosen, ...part }
  const query = queryOf(scope)
  const [{ page, of }, setPage] = useState({ page: 1, of: '' })
  const closeButton = useRef(null)
  const panel = useRef(null)
  const about = `${figure}?${query}`
  const { data, problem, loading } = useResult(
    ledger && `/files/${ledger.id}/explain/${about}&page=${of === about ? page : 1}`,
  )
  // While another figure loads, the last answer belongs to the old one.
  const result = data?.figure === figure ? data : null
  const { name, meaning, steps } = FIGURES[figure]

  useEffect(() => {
    closeButton.current.focus({ preventScroll: true })
    panel.current.scrollTop = 0
  }, [figure])

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const value = result?.now[figure]
  const lines = inUse(
    steps.map((step) => ({ ...step, id: step.figure, optional: step.figure === 'other' })),
    ledger,
  )

  return (
    <aside className="explain" aria-labelledby="explain-title" ref={panel}>
      <div className="explain-head">
        <span className="muted">Explain this figure</span>
        <button type="button" className="button line" ref={closeButton} onClick={onClose}>
          Close
        </button>
      </div>
      <h2 id="explain-title">{name}</h2>
      <div className={`figure ${value < 0 ? 'loss' : ''}`} aria-busy={loading}>
        <Value>{writeFigure(figure, value)}</Value>
      </div>
      {result && (
        <p>
          <Change
            figure={figure}
            now={value}
            before={result.before?.[figure]}
            against={periodName(yearBefore(scope.period))}
          />
        </p>
      )}
      <p className="muted">{scopeName(scope)}</p>
      {result?.why && <p className="notice">{`Not available. ${result.why}.`}</p>}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}

      <h3>Meaning</h3>
      <p>{meaning}</p>

      <h3>Calculation</h3>
      {lines.length === 0 ? (
        <p>A direct total of the ledger entries listed below. No formula is applied.</p>
      ) : (
        <ul className="steps">
          {lines.map(({ sign, figure: other, name: called, text, earlier }, i) => (
            <li key={`${i}-${other ?? text}`}>
              <span>{i === 0 ? '' : sign}</span>
              {text ? (
                <span>{text}</span>
              ) : (
                <>
                  <span>
                    {other in FIGURES && !earlier ? (
                      <button type="button" className="line-name" onClick={() => openFigure(other, part)}>
                        {called ?? FIGURES[other].name}
                      </button>
                    ) : (
                      called
                    )}
                  </span>
                  <Value>{writeAmount(other, (earlier ? result?.before : result?.now)?.[other])}</Value>
                </>
              )}
            </li>
          ))}
          <li>
            <span>=</span>
            <span>{name}</span>
            <Value>{writeFigure(figure, value)}</Value>
          </li>
        </ul>
      )}

      <h3>Data fixes behind it</h3>
      {result?.fixes.length ? (
        <ul className="plain">
          {result.fixes.map((fix) => (
            <li key={fix.id}>
              {fixSummary(fix)}
              <span className="muted">{problemName(fix.problem)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{result ? 'No treatment on Data quality changes these entries.' : 'Treatments that change these entries are listed here.'}</p>
      )}
      {result?.notes.length > 0 && (
        <>
          <h3>Worth knowing</h3>
          <ul className="plain">
            {result.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      )}

      <h3>Ledger entries</h3>
      {result?.total > 0 ? (
        <>
          <p className="muted">{`${count(result.total)} ${result.total === 1 ? 'entry' : 'entries'}, the largest first. Row numbers are those of your file.`}</p>
          <ul className="entries">
            {result.entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.account}</strong>
                  <b>{exactRupees(entry.amount)}</b>
                </div>
                <span className="muted">
                  {[
                    `Row ${count(entry.row_number)}`,
                    entry.date && shortDate(entry.date),
                    ledger.segments.length > 0 && groupName(entry.segment),
                    ledger.regions.length > 0 && groupName(entry.region),
                    entry.fixed && 'treated on Data quality',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </li>
            ))}
          </ul>
          {result.pages > 1 && (
            <div className="pages">
              <Button disabled={loading || result.page <= 1} onClick={() => setPage({ page: result.page - 1, of: about })}>
                Back
              </Button>
              <span className="muted">{`Page ${count(result.page)} of ${count(result.pages)}`}</span>
              <Button
                disabled={loading || result.page >= result.pages}
                onClick={() => setPage({ page: result.page + 1, of: about })}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : (
        <p>{result ? 'No entries match.' : loading ? 'Finding the entries…' : 'The exact entries that add up to this figure are listed here.'}</p>
      )}
      {!ledger && (
        <Button to="/data-import" look="solid">
          Import a ledger
        </Button>
      )}
    </aside>
  )
}

/** Invested capital is a balance and not a figure of its own, so it is always written in rupees. */
const writeAmount = (id, value) => (id in FIGURES ? writeFigure(id, value) : exactRupees(value))
