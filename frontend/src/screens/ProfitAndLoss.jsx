import { STATEMENT, growth, inUse, waterfall } from '../lib/figures.js'
import { percent, rupees, signedPercent } from '../lib/format.js'
import { monthLabels, periodName, yearBefore } from '../lib/period.js'
import { Chart, Waterfall } from '../parts/Chart.jsx'
import { EmptyPanel, NoData } from '../parts/Empty.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { Filters } from '../parts/Filters.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { scopeName, useFigures, useShared } from '../state.js'

const DEFINITIONS = [
  ['Gross profit', 'Revenue less the direct cost of the goods sold.'],
  ['Operating profit', 'Gross profit less the cost of running the business.'],
  ['Net profit', 'The amount remaining after finance cost and income tax.'],
]

const share = (now, id) => (now?.revenue > 0 && typeof now[id] === 'number' ? percent((100 * now[id]) / now.revenue) : null)

export default function ProfitAndLoss() {
  const { period, scope, ledger, openFigure } = useShared()
  const figures = useFigures()
  const result = figures.data
  const lines = inUse(STATEMENT, ledger)
  const months = result?.months ?? []
  const labels = monthLabels(months.map(({ month }) => month))
  const monthly = (figure) => months.map(({ now }) => now?.[figure] ?? null)
  const steps = result ? waterfall(result.now, lines) : []
  return (
    <Screen
      title="Profit and loss"
      about="How revenue is converted into net profit, and where costs arise."
      next={{ to: '/report', name: 'Prepare management report' }}
    >
      <Filters />
      <NoData result={figures} notes={result?.notes} empty={result && !result.active.length}>
        Import a ledger to fill in the statement.
      </NoData>
      <PanelGrid>
        <Panel
          size={16}
          title="Profit and loss statement"
          note={`${scopeName(scope)}. Select a line to see how it is calculated.`}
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
            rows={lines.map((line) => ({
              ...line,
              name: (
                <ExplainButton figure={line.id} className="line-name">
                  {line.name}
                </ExplainButton>
              ),
              cells: result && [
                rupees(result.now[line.id]),
                rupees(result.before?.[line.id]),
                signedPercent(growth(result.now[line.id], result.before?.[line.id])),
                share(result.now, line.id),
              ],
            }))}
          />
          {result && !result.before && result.active.length > 0 && (
            <p className="muted table-note">The ledger has no entries for the same months a year earlier.</p>
          )}
        </Panel>
        <Panel size={10} title="Profit margins by month" note="Gross and net profit as a share of revenue">
          {result ? (
            <Chart
              label="Profit margins by month"
              across="Month"
              inPercent
              labels={labels}
              series={[
                { name: 'Gross margin', kind: 'line', color: 'var(--chart-main)', values: monthly('grossMargin'), labelled: 'peaks' },
                { name: 'Net margin', kind: 'line', color: 'var(--chart-accent)', values: monthly('netMargin'), labelled: 'peaks' },
              ]}
            />
          ) : (
            <EmptyPanel>Each month’s margins are drawn here.</EmptyPanel>
          )}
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
        <Panel title="From revenue to net profit" note={`${scopeName(scope)}. Each step shows the amount deducted.`}>
          {steps.length > 0 ? (
            <Waterfall label="From revenue to net profit" steps={steps} onPick={(id) => openFigure(id)} />
          ) : (
            <EmptyPanel title={result ? 'No entries in this period' : undefined}>
              Each cost takes a step down from revenue here.
            </EmptyPanel>
          )}
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
