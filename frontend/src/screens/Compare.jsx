import { useState } from 'react'
import { MONTHS, currentYear, yearName } from '../lib/period.js'
import { EmptyPanel, NoData } from '../parts/Empty.jsx'
import { EmptyChart } from '../parts/EmptyChart.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'

const GROUPINGS = {
  segment: { name: 'Business segment', one: 'segment' },
  region: { name: 'Region', one: 'region' },
  quarter: { name: 'Quarter', one: 'quarter', rows: ['Q1', 'Q2', 'Q3', 'Q4'] },
}
const MEASURES = ['Revenue', 'Total expenses', 'Gross profit', 'Net profit']

export default function Compare() {
  const [grouping, setGrouping] = useState('segment')
  const [measure, setMeasure] = useState('Revenue')
  const { name, one, rows = [] } = GROUPINGS[grouping]
  const now = yearName(currentYear())
  const before = yearName(currentYear() - 1)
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
            {MEASURES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
        <p className="muted">
          {now} compared with {before}
        </p>
      </div>
      <NoData>Import a ledger that covers both years to compare them.</NoData>
      <PanelGrid>
        <Panel title={`Performance by ${one}`}>
          <Table
            label={`Performance by ${one}`}
            minWidth={860}
            columns={[
              { name },
              { name: `${measure} ${now}`, number: true },
              { name: `${measure} ${before}`, number: true },
              { name: 'Growth', number: true },
              ...['Revenue', 'Total expenses', 'Net profit']
                .filter((column) => column !== measure)
                .map((column) => ({ name: column, number: true })),
              { name: 'Net margin', number: true },
            ]}
            rows={rows.map((row) => ({ id: row, name: row }))}
            empty={`Each ${one} in your ledger gets a row here.`}
          />
        </Panel>
        <Panel size={10} title={`Revenue distribution by ${one}`} note={`Share of total revenue, ${now}`}>
          <EmptyPanel>{`Each ${one} is shown here as a share of the total.`}</EmptyPanel>
        </Panel>
        <Panel size={16} title={`${measure} by ${one}`} note="Values shown in ₹ lakh">
          <EmptyChart label={`${measure} by ${one}`} unit="₹ lakh" across={name} labels={rows} />
        </Panel>
        <Panel title={`${measure} trend`} note={`Month by month, ${now} and ${before}`}>
          <EmptyChart label={`${measure} trend`} unit="₹ lakh" across="Month" labels={MONTHS} />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
