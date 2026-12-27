import { useState } from 'react'
import { FIGURES, STATEMENT } from '../lib/figures.js'
import { MONTHS, periodName, yearBefore } from '../lib/period.js'
import { NoData, Value } from '../parts/Empty.jsx'
import { EmptyChart } from '../parts/EmptyChart.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { PeriodSelect } from '../parts/Filters.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { useShared } from '../state.js'

const FORMATS = [
  ['PDF', 'Report as previewed'],
  ['Excel', 'Ledger and summary tables'],
  ['CSV', 'Treated ledger records'],
]
const CONDENSED = [
  'revenue',
  'goods',
  'grossProfit',
  'operatingCosts',
  'operatingProfit',
  'finance',
  'tax',
  'netProfit',
]

function sections(period) {
  const now = `${periodName(period)} (₹)`
  const before = `${periodName(yearBefore(period))} (₹)`
  return [
    {
      name: 'Financial summary',
      content: (
        <div className="summary">
          {['revenue', 'expenses', 'netProfit', 'netMargin'].map((figure) => (
            <div key={figure}>
              <div className="muted">{FIGURES[figure].name}</div>
              <div className="figure">
                <Value />
              </div>
              <ExplainButton figure={figure} />
            </div>
          ))}
        </div>
      ),
    },
    {
      name: 'Revenue and net profit by month',
      content: (
        <EmptyChart label="Revenue and net profit by month" unit="₹ lakh" across="Month" labels={MONTHS} height={200} />
      ),
    },
    {
      name: 'Condensed profit and loss statement',
      content: (
        <Table
          label="Condensed profit and loss statement"
          minWidth={560}
          columns={[
            { name: 'Particulars' },
            { name: now, number: true },
            { name: before, number: true },
            { name: 'Change', number: true },
          ]}
          rows={CONDENSED.map((id) => STATEMENT.find((line) => line.id === id))}
        />
      ),
    },
    {
      name: 'Performance by business segment',
      content: (
        <Table
          label="Performance by business segment"
          minWidth={560}
          columns={[
            { name: 'Business segment' },
            { name: 'Revenue (₹)', number: true },
            { name: 'Net profit (₹)', number: true },
            { name: 'Net margin', number: true },
            { name: 'Revenue growth', number: true },
          ]}
          rows={[]}
          empty="Each segment in your ledger gets a row here."
        />
      ),
    },
    {
      name: 'Basis of preparation',
      content: <p>The corrections made to the ledger, and any figure that could not be reported, are stated here.</p>,
    },
  ]
}

export default function Report() {
  const { period } = useShared()
  const [hidden, setHidden] = useState([])
  const [format, setFormat] = useState('PDF')
  const all = sections(period)
  const shown = all.filter((section) => !hidden.includes(section.name))

  const toggle = (name) =>
    setHidden(hidden.includes(name) ? hidden.filter((other) => other !== name) : [...hidden, name])

  return (
    <Screen title="Management report" about="Select the period and sections, review the report and export it.">
      <NoData>Import a ledger to prepare a report you can share.</NoData>
      <div className="report">
        <article>
          <p className="muted">Management report</p>
          <h2>{periodName(period)}</h2>
          {shown.map((section) => (
            <section key={section.name}>
              <h3>{section.name}</h3>
              {section.content}
            </section>
          ))}
          {shown.length === 0 && <p>Every section is switched off. Select at least one to see the report.</p>}
        </article>
        <aside className="panel">
          <label htmlFor="report-period">Reporting period</label>
          <PeriodSelect id="report-period" className="field" />
          <fieldset>
            <legend>Report sections</legend>
            {all.map(({ name }) => (
              <label key={name}>
                <input type="checkbox" checked={!hidden.includes(name)} onChange={() => toggle(name)} />
                {name}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Export format</legend>
            {FORMATS.map(([name, holds]) => (
              <label key={name}>
                <input type="radio" name="format" checked={format === name} onChange={() => setFormat(name)} />
                <span>
                  {name}
                  <span className="muted">{holds}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="button solid" disabled aria-describedby="export-note">
            Export {format}
          </button>
          <p className="muted" id="export-note">
            Export opens once there is a ledger to report on.
          </p>
        </aside>
      </div>
    </Screen>
  )
}
