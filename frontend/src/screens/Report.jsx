import { useState } from 'react'
import { STATEMENT, growth } from '../lib/figures.js'
import { groupName, percent, rupees, signedPercent } from '../lib/format.js'
import { monthLabels, periodName, yearBefore } from '../lib/period.js'
import { Chart } from '../parts/Chart.jsx'
import { EmptyPanel, NoData } from '../parts/Empty.jsx'
import { GroupSelect, PeriodSelect } from '../parts/Filters.jsx'
import { KeyFigure } from '../parts/KeyFigure.jsx'
import { Observations } from '../parts/Observations.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { scopeName, useFigures, useShared } from '../state.js'

const FORMATS = [
  { id: 'PDF', holds: 'Report as previewed' },
  { id: 'Excel', holds: 'Summary tables and treated ledger records', path: 'excel' },
  { id: 'CSV', holds: 'Treated ledger records', path: 'csv' },
]
const CONDENSED = ['revenue', 'goods', 'grossProfit', 'operatingCosts', 'operatingProfit', 'finance', 'tax', 'netProfit']

function sections(result, period) {
  const now = `${periodName(period)} (₹)`
  const before = `${periodName(yearBefore(period))} (₹)`
  const months = result?.months ?? []
  const monthly = (figure) => months.map((month) => month.now?.[figure] ?? null)
  return [
    {
      name: 'Financial summary',
      content: (
        <div className="summary">
          {['revenue', 'expenses', 'netProfit', 'netMargin'].map((figure) => (
            <KeyFigure key={figure} figure={figure} result={result} />
          ))}
        </div>
      ),
    },
    { name: 'Key observations', content: <Observations result={result} /> },
    {
      name: 'Revenue and net profit by month',
      content: result ? (
        <Chart
          label="Revenue and net profit by month"
          across="Month"
          height={220}
          labels={monthLabels(months.map(({ month }) => month))}
          series={[
            { name: 'Revenue', kind: 'bar', color: 'var(--chart-main)', values: monthly('revenue'), labelled: 'peaks' },
            { name: 'Net profit', kind: 'bar', color: 'var(--chart-accent)', values: monthly('netProfit'), signed: true },
          ]}
        />
      ) : (
        <EmptyPanel>Each month gets a pair of bars here.</EmptyPanel>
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
          rows={CONDENSED.map((id) => ({
            ...STATEMENT.find((line) => line.id === id),
            cells: result && [
              rupees(result.now[id]),
              rupees(result.before?.[id]),
              signedPercent(growth(result.now[id], result.before?.[id])),
            ],
          }))}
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
          rows={(result?.segments ?? []).map((row) => ({
            id: row.name,
            name: groupName(row.name),
            cells: [
              rupees(row.revenue),
              rupees(row.netProfit),
              percent(row.netMargin),
              signedPercent(row.revenueGrowth),
            ],
          }))}
          empty={result ? 'This ledger has no segments.' : 'Each segment in your ledger gets a row here.'}
        />
      ),
    },
    {
      name: 'Basis of preparation',
      content: result ? (
        <ul className="observations">
          {result.basis.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <p>The corrections made to the ledger, and any figure that could not be reported, are stated here.</p>
      ),
    },
  ]
}

export default function Report() {
  const { period, scope, ledger, query, segment, setSegment, region, setRegion } = useShared()
  const figures = useFigures()
  const result = figures.data
  const [hidden, setHidden] = useState([])
  const [format, setFormat] = useState('PDF')
  const all = sections(result, period)
  const shown = all.filter((section) => !hidden.includes(section.name))
  const { path } = FORMATS.find(({ id }) => id === format)
  const ready = result?.active.length > 0

  const toggle = (name) =>
    setHidden(hidden.includes(name) ? hidden.filter((other) => other !== name) : [...hidden, name])

  /** The browser's own print window saves the page as a PDF, and suggests the title as the file name. */
  function print() {
    const title = document.title
    document.title = `DataLens management report ${periodName(period)}`
    window.print()
    document.title = title
  }

  return (
    <Screen title="Management report" about="Select the period and sections, review the report and export it.">
      <NoData result={figures} empty={result && !result.active.length}>
        Import a ledger to prepare a report you can share.
      </NoData>
      <div className="report">
        <article aria-busy={figures.loading}>
          <p className="muted">Management report</p>
          <h2>{periodName(period)}</h2>
          <p className="muted">{`${scopeName(scope)}. Amounts in Indian rupees.`}</p>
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
          <label htmlFor="report-segment">Business segment</label>
          <GroupSelect
            id="report-segment"
            className="field"
            label="Business segment"
            all="All segments"
            names={ledger?.segments}
            value={segment}
            onChange={setSegment}
          />
          <label htmlFor="report-region">Region</label>
          <GroupSelect
            id="report-region"
            className="field"
            label="Region"
            all="All regions"
            names={ledger?.regions}
            value={region}
            onChange={setRegion}
          />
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
            {FORMATS.map(({ id, holds }) => (
              <label key={id}>
                <input type="radio" name="format" checked={format === id} onChange={() => setFormat(id)} />
                <span>
                  {id}
                  <span className="muted">{holds}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {ready && path ? (
            <a className="button solid" href={`/api/files/${ledger.id}/export/${path}?${query}`} download>
              {`Export ${format}`}
            </a>
          ) : (
            <button type="button" className="button solid" disabled={!ready} onClick={print} aria-describedby="export-note">
              {`Export ${format}`}
            </button>
          )}
          <p className="muted" id="export-note">
            {!ready
              ? 'Export opens once there are figures to report on.'
              : path
                ? 'The file covers the period, segment and region chosen above.'
                : 'Your browser’s print window opens. Choose “Save as PDF” there.'}
          </p>
        </aside>
      </div>
    </Screen>
  )
}
