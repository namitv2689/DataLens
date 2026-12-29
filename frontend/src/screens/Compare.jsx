import { useState } from 'react'
import { FIGURES, growth } from '../lib/figures.js'
import { groupName, percent, rupees, signedPercent } from '../lib/format.js'
import { currentYear, monthLabels, yearName } from '../lib/period.js'
import { Chart } from '../parts/Chart.jsx'
import { Donut } from '../parts/Donut.jsx'
import { EmptyPanel, NoData } from '../parts/Empty.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { useResult, useShared } from '../state.js'

const GROUPINGS = {
  segment: { name: 'Business segment', one: 'segment' },
  region: { name: 'Region', one: 'region' },
  quarter: { name: 'Quarter', one: 'quarter' },
}
const MEASURES = {
  revenue: 'Revenue',
  expenses: 'Total expenses',
  grossProfit: 'Gross profit',
  netProfit: 'Net profit',
}

export default function Compare() {
  const { ledger, status, openFigure } = useShared()
  const [grouping, setGrouping] = useState('segment')
  const [measure, setMeasure] = useState('revenue')
  const [year, setYear] = useState(null)
  const comparison = useResult(
    status === 'ready' ? `/files/${ledger.id}/compare?by=${grouping}${year === null ? '' : `&year=${year}`}` : null,
  )
  const result = comparison.data
  const { name, one } = GROUPINGS[grouping]
  const measureName = MEASURES[measure]
  const shownYear = result?.year ?? currentYear()
  const now = yearName(shownYear)
  const before = yearName(shownYear - 1)
  const wholeYear = { start: shownYear * 12 + 3, months: 12 }
  const others = Object.keys(MEASURES).filter((id) => id !== measure && id !== 'grossProfit')
  const rows = result?.rows ?? []
  const hasBefore = Boolean(result?.total?.before)
  const months = result?.months ?? []
  const part = (row) => ({
    segment: grouping === 'segment' ? row.name : null,
    region: grouping === 'region' ? row.name : null,
    period: grouping === 'quarter' ? { start: row.start, months: 3 } : wholeYear,
  })
  const explain = (i) => rows[i].now[measure] !== null && openFigure(measure, part(rows[i]))

  const tableRow = (row, total) => {
    const change = growth(row.now[measure], row.before?.[measure])
    return {
      id: row.name,
      total,
      name: total ? (
        'Total'
      ) : (
        <ExplainButton figure={measure} part={part(row)} className="line-name">
          {groupName(row.name)}
        </ExplainButton>
      ),
      cells: [
        rupees(row.now[measure]),
        rupees(row.before?.[measure]),
        signedPercent(change),
        ...others.map((id) => rupees(row.now[id])),
        percent(row.now.netMargin),
      ],
      sort: [
        groupName(row.name),
        row.now[measure],
        row.before?.[measure],
        change,
        ...others.map((id) => row.now[id]),
        row.now.netMargin,
      ],
    }
  }

  return (
    <Screen
      title="Comparative analysis"
      about="Performance compared across business segments, regions and periods."
      next={{ to: '/report', name: 'Prepare management report' }}
    >
      <div className="controls">
        <div>
          <label htmlFor="grouping">Compare by</label>
          <select id="grouping" className="field" value={grouping} onChange={(e) => setGrouping(e.target.value)}>
            {Object.entries(GROUPINGS).map(([id, option]) => (
              <option key={id} value={id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="measure">Measure</label>
          <select id="measure" className="field" value={measure} onChange={(e) => setMeasure(e.target.value)}>
            {Object.entries(MEASURES).map(([id, option]) => (
              <option key={id} value={id}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="year">Financial year</label>
          <select
            id="year"
            className="field"
            value={shownYear}
            disabled={!result?.years.length}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {(result?.years.length ? result.years : [shownYear]).map((option) => (
              <option key={option} value={option}>
                {yearName(option)}
              </option>
            ))}
          </select>
        </div>
        <p className="muted">
          {result && !hasBefore ? `The ledger has no entries for ${before}` : `${now} compared with ${before}`}
          {result?.active.length > 0 && result.active.length < 12 && `, for the ${result.active.length} months with entries`}
        </p>
      </div>
      <NoData result={comparison} notes={ledger?.notes}>
        Import a ledger that covers both years to compare them.
      </NoData>
      <PanelGrid>
        <Panel title={`Performance by ${one}`} note="Amounts in ₹. Select a column to sort, or a name to see the entries behind it.">
          <Table
            key={grouping}
            sortable
            label={`Performance by ${one}`}
            minWidth={860}
            columns={[
              { name },
              { name: `${measureName} ${now}`, number: true },
              { name: `${measureName} ${before}`, number: true },
              { name: 'Growth', number: true },
              ...others.map((id) => ({ name: MEASURES[id], number: true })),
              { name: 'Net margin', number: true },
            ]}
            rows={rows.length ? [...rows.map((row) => tableRow(row)), tableRow(result.total, true)] : []}
            empty={result ? `This ledger has no ${one}s.` : `Each ${one} in your ledger gets a row here.`}
          />
        </Panel>
        <Panel size={10} title={`Revenue distribution by ${one}`} note={`Share of total revenue, ${now}`}>
          {rows.length > 0 ? (
            <Donut
              label={`Revenue distribution by ${one}`}
              total="Revenue"
              parts={rows.map((row, i) => ({ id: i, name: groupName(row.name), value: row.now.revenue }))}
              onPick={(i) => openFigure('revenue', part(rows[i]))}
            />
          ) : (
            <EmptyPanel title={result ? 'Not available' : undefined}>{`Each ${one} is shown here as a share of the total.`}</EmptyPanel>
          )}
        </Panel>
        <Panel size={16} title={`${measureName} by ${one}`} note={hasBefore ? `${now} and ${before}` : now}>
          {rows.length > 0 ? (
            <Chart
              label={`${measureName} by ${one}`}
              across={name}
              labels={rows.map((row) => groupName(row.name))}
              wrap={12}
              minWidth={rows.length * (hasBefore ? 128 : 96)}
              series={[
                ...(hasBefore
                  ? [{ name: before, kind: 'bar', color: 'var(--chart-before-bar)', values: rows.map((row) => row.before?.[measure] ?? null), labelled: 'all' }]
                  : []),
                { name: now, kind: 'bar', color: 'var(--chart-main)', values: rows.map((row) => row.now[measure]), labelled: 'all', signed: true },
              ]}
              onPick={explain}
              pickHint={`Select a ${one} to see the entries behind it.`}
            />
          ) : (
            <EmptyPanel title={result ? 'Not available' : undefined}>{`Each ${one} gets a pair of bars here.`}</EmptyPanel>
          )}
        </Panel>
        <Panel title={`${measureName} trend`} note={`Month by month, all segments and regions`}>
          {months.length > 0 ? (
            <Chart
              label={`${measureName} trend`}
              across="Month"
              labels={monthLabels(months.map(({ month }) => month))}
              series={[
                { name: now, kind: 'line', color: 'var(--chart-accent)', values: months.map((month) => month.now?.[measure] ?? null), labelled: 'peaks' },
                ...(hasBefore
                  ? [{ name: before, kind: 'line', dashed: true, color: 'var(--chart-before)', values: months.map((month) => month.before?.[measure] ?? null) }]
                  : []),
              ]}
            />
          ) : (
            <EmptyPanel>{`${FIGURES[measure].name} is drawn month by month here.`}</EmptyPanel>
          )}
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
