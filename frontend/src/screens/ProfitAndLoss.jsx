import { STATEMENT } from '../lib/figures.js'
import { MONTHS, periodName, yearBefore } from '../lib/period.js'
import { NoData } from '../parts/Empty.jsx'
import { EmptyChart } from '../parts/EmptyChart.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { Filters } from '../parts/Filters.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { useShared } from '../state.js'

const DEFINITIONS = [
  ['Gross profit', 'Revenue less the direct cost of the goods sold.'],
  ['Operating profit', 'Gross profit less the cost of running the business.'],
  ['Net profit', 'The amount remaining after finance cost and income tax.'],
]

// The waterfall steps down from revenue, so the subtotal of operating costs is left out.
const STEPS = STATEMENT.filter((line) => line.id !== 'operatingCosts').map((line) => line.name)

export default function ProfitAndLoss() {
  const { period } = useShared()
  const scope = `${periodName(period)}, all segments, all regions`
  return (
    <Screen
      title="Profit and loss"
      about="How revenue is converted into net profit, and where costs arise."
      next={{ to: '/report', name: 'Prepare management report' }}
    >
      <Filters />
      <NoData>Import a ledger to fill in the statement.</NoData>
      <PanelGrid>
        <Panel
          size={16}
          title="Profit and loss statement"
          note={`${scope}. Select a line to see how it is calculated.`}
        >
          <Table
            label="Profit and loss statement"
            minWidth={620}
            columns={[
              { name: 'Particulars' },
              { name: `${periodName(period)} (₹)`, number: true },
              { name: `${periodName(yearBefore(period))} (₹)`, number: true },
              { name: 'Change', number: true },
              { name: '% of revenue', number: true },
            ]}
            rows={STATEMENT.map((line) => ({
              ...line,
              name: (
                <ExplainButton figure={line.id} className="line-name">
                  {line.name}
                </ExplainButton>
              ),
            }))}
          />
        </Panel>
        <Panel size={10} title="Profit margins by month" note="Gross and net profit as a share of revenue">
          <EmptyChart label="Profit margins by month" unit="% of revenue" across="Month" labels={MONTHS} />
          <div className="definitions">
            <h3>Definitions</h3>
            <dl>
              {DEFINITIONS.map(([term, meaning]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>
        <Panel title="From revenue to net profit" note={`${scope}. Each step shows the amount deducted, in ₹ lakh.`}>
          <EmptyChart
            label="From revenue to net profit"
            unit="₹ lakh"
            across="Statement line"
            labels={STEPS}
            height={280}
            minWidth={1000}
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
