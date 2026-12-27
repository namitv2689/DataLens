import { COSTS } from '../lib/figures.js'
import { EmptyPanel, NoData, Value } from '../parts/Empty.jsx'
import { EmptyChart } from '../parts/EmptyChart.jsx'
import { Filters } from '../parts/Filters.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'

const MEASURES = ['Revenue', 'Cost of goods sold', 'Salaries', 'Marketing', 'Logistics', 'Net profit']
const ACCOUNTS = ['Revenue', ...COSTS.map((cost) => cost.name), 'Net profit']

/** Every pair of measures once. The other half of the square would repeat it. */
function Correlations() {
  const across = MEASURES.slice(0, -1)
  return (
    <div className="scroll" role="region" aria-label="Correlation between monthly totals" tabIndex={0}>
      <table className="matrix">
        <thead>
          <tr>
            <td />
            {across.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MEASURES.slice(1).map((name, row) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {across.map((other, column) => (
                <td key={other} className={column <= row ? 'cell' : ''}>
                  {column <= row && <Value />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Statistics() {
  return (
    <Screen
      title="Statistical analysis"
      about="Relationships between measures, unusual entries and the spread of monthly totals."
      next={{ to: '/compare', name: 'View comparative analysis' }}
    >
      <Filters withPeriod={false} />
      <NoData>Import a ledger to calculate these statistics.</NoData>
      <PanelGrid>
        <Panel
          size={16}
          title="Correlation between monthly totals"
          note="1.00 means two measures move together. −1.00 means they move in opposite directions."
        >
          <Correlations />
        </Panel>
        <Panel size={10} title="Interpretation" note="Generated from the figures on this page">
          <EmptyPanel>What the correlations suggest is described here in plain words.</EmptyPanel>
          <p className="muted">Correlation indicates that measures move together. It does not establish cause.</p>
        </Panel>
        <Panel title="Unusual cost entries" note="Costs more than twice the typical amount are flagged for checking.">
          <EmptyChart
            label="Unusual cost entries"
            unit="Multiple of the typical amount for the same account, segment and region"
            across="Quarter beginning"
            labels={['Apr', 'Jul', 'Oct', 'Jan']}
          />
          <Table
            label="Flagged cost entries"
            minWidth={820}
            columns={[
              { name: 'Month' },
              { name: 'Account' },
              { name: 'Segment' },
              { name: 'Region' },
              { name: 'Amount', number: true },
              { name: 'Typical amount', number: true },
              { name: 'Multiple', number: true },
            ]}
            rows={[]}
            empty="Flagged entries are listed here."
          />
        </Panel>
        <Panel title="Statistical summary of monthly totals" note="In rupees">
          <Table
            label="Statistical summary of monthly totals"
            minWidth={820}
            columns={[
              { name: 'Account' },
              { name: 'Mean', number: true },
              { name: 'Median', number: true },
              { name: 'Standard deviation', number: true },
              { name: 'Lowest', number: true },
              { name: 'Highest', number: true },
            ]}
            rows={ACCOUNTS.map((name) => ({ id: name, name, total: name === 'Net profit' }))}
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
