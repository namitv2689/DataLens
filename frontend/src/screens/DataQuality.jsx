import { useEffect, useState } from 'react'
import { getFile, getFiles, getQuality } from '../api.js'
import { count, percent } from '../lib/format.js'
import { PROBLEMS, problemDetail } from '../lib/quality.js'
import { Button } from '../parts/Button.jsx'
import { EmptyPanel, Value } from '../parts/Empty.jsx'
import { FixHistory } from '../parts/FixHistory.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { ProblemReview } from '../parts/ProblemReview.jsx'
import { Screen } from '../parts/Screen.jsx'

const SUMMARY = [
  { name: 'Records received', note: 'Every row in the file', show: ({ received }) => count(received) },
  { name: 'Records retained', note: 'After the treatments you choose', show: ({ retained }) => count(retained) },
  { name: 'Fields completed', note: 'The share of cells that hold a value', show: ({ completed }) => percent(completed) },
  { name: 'Records to review', note: 'With at least one open problem', show: ({ affected }) => count(affected) },
]

async function load() {
  const current = (await getFiles()).find((file) => file.is_current)
  if (!current) return {}
  const file = await getFile(current.id)
  return { file, overview: file.matches ? await getQuality(file.id) : null }
}

/** What stands above the figures: what to do first, or how far the review is. */
function Status({ file, overview }) {
  if (!overview) {
    return (
      <div className="no-data">
        <p>
          <strong>{file ? `${file.name} isn’t ready yet` : 'No data yet'}</strong>
          {file
            ? 'Confirm which column is which on Data import, and the checks run here.'
            : 'Import a ledger and DataLens runs the checks below.'}
        </p>
        <Button to="/data-import" look="solid">
          {file ? 'Confirm the columns' : 'Import a ledger'}
        </Button>
      </div>
    )
  }
  const open = PROBLEMS.filter(({ id }) => overview.problems[id].count > 0).length
  return (
    <div className="no-data" role="status">
      <p>
        <strong>{file.name}</strong>
        {open
          ? `${open} of ${PROBLEMS.length} checks found something. Review each one and choose what to do.`
          : 'Every problem is fixed or knowingly kept.'}
      </p>
    </div>
  )
}

export default function DataQuality() {
  const [{ file, overview }, setData] = useState({})
  const [problem, setProblem] = useState('')
  const [open, setOpen] = useState(null)

  useEffect(() => {
    load().then(setData, (error) => setProblem(error.message))
  }, [])

  const update = (next) => setData({ file, overview: next })

  return (
    <Screen
      title="Data quality"
      about="Review each problem found in the ledger and choose how it should be treated."
      next={{ to: '/overview', name: 'View overview' }}
    >
      {problem ? (
        <p role="alert" className="notice problem">
          {problem}
        </p>
      ) : (
        <Status file={file} overview={overview} />
      )}
      {overview?.unread_dates > 0 && (
        <p className="notice">
          {`${count(overview.unread_dates)} dates are written correctly, but monthly figures can’t use them until read_date in backend/dates.py is written.`}
        </p>
      )}
      <div className="strip four">
        {SUMMARY.map(({ name, note, show }) => (
          <section key={name} className="panel">
            <div className="key-figure">
              <h3>{name}</h3>
              <div className="figure">
                <Value>{overview && show(overview)}</Value>
              </div>
              <p className="muted">{note}</p>
            </div>
          </section>
        ))}
      </div>
      <PanelGrid>
        <Panel
          size={16}
          title="Checks on every ledger"
          note="You decide how each problem is treated. The original file is not altered."
        >
          <ul className="checks">
            {PROBLEMS.map((check) => {
              const found = overview?.problems[check.id].count
              const detail = overview && problemDetail(check.id, overview)
              return (
                <li key={check.id}>
                  <span className={`count ${found === 0 ? 'clear' : ''}`}>
                    <Value>{count(found)}</Value>
                  </span>
                  <div>
                    <div className="check-head">
                      <div>
                        <h3>{check.name}</h3>
                        <p className="muted">{check.why}</p>
                        {detail && <p>{detail}</p>}
                      </div>
                      {found > 0 && (
                        <Button
                          aria-expanded={open === check.id}
                          aria-label={`${open === check.id ? 'Close' : 'Review'} ${check.name.toLowerCase()}`}
                          onClick={() => setOpen(open === check.id ? null : check.id)}
                        >
                          {open === check.id ? 'Close' : 'Review'}
                        </Button>
                      )}
                    </div>
                    {found > 0 && open === check.id && (
                      <ProblemReview fileId={file.id} problem={check} overview={overview} onFixed={update} />
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
        <Panel
          size={10}
          title="Treatment register"
          note="Every decision, with the value before and after. Any of them can be undone."
        >
          {overview?.fixes.length ? (
            <FixHistory fileId={file.id} fixes={overview.fixes} onUndone={update} />
          ) : (
            <EmptyPanel>Each decision you make is recorded here.</EmptyPanel>
          )}
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
