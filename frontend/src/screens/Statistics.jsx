import { FIGURES } from '../lib/figures.js'
import { count, exactRupees, groupName, rupees, shortDate, twoDecimals } from '../lib/format.js'
import { monthName } from '../lib/period.js'
import { EmptyPanel, NoData, Value } from '../parts/Empty.jsx'
import { Filters } from '../parts/Filters.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { UnusualCosts } from '../parts/UnusualCosts.jsx'
import { useResult, useShared } from '../state.js'

const MEASURES = ['revenue', 'goods', 'salaries', 'marketing', 'logistics', 'netProfit']
const nameOf = (id) => (id === 'revenue' ? 'Revenue' : FIGURES[id].name)

/** Every pair of measures once. The other half of the square would repeat it. */
function Correlations({ measures, pairs }) {
  const across = measures.slice(0, -1)
  const valueOf = (one, other) => pairs?.find((pair) => pair.one === one && pair.other === other)?.value
  return (
    <div className="scroll" role="region" aria-label="Correlation between monthly totals" tabIndex={0}>
      <table className="matrix">
        <thead>
          <tr>
            <td />
            {across.map((id) => (
              <th key={id} scope="col">
                {nameOf(id)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {measures.slice(1).map((one, row) => (
            <tr key={one}>
              <th scope="row">{nameOf(one)}</th>
              {across.map((other, column) => {
                if (column > row) return <td key={other} />
                const value = valueOf(one, other)
                const share = Math.abs(value ?? 0)
                return (
                  <td
                    key={other}
                    className={`cell ${share > 0.6 ? 'bright' : ''}`}
                    style={{ '--color': value < 0 ? 'var(--chart-accent)' : 'var(--silver)', '--share': `${85 * share}%` }}
                  >
                    <Value>{twoDecimals(value)}</Value>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Statistics() {
  const { ledger, status, segment, region } = useShared()
  const query = new URLSearchParams()
  if (segment !== null) query.set('segment', segment)
  if (region !== null) query.set('region', region)
  const statistics = useResult(status === 'ready' ? `/files/${ledger.id}/statistics?${query}` : null)
  const result = statistics.data
  const months = result?.months ?? []
  const measures = result ? result.measures : MEASURES
  const extreme = (value, month) => (value === null ? null : `${rupees(value)} (${monthName(month)})`)
  return (
    <Screen
      title="Statistical analysis"
      about="Relationships between measures, unusual entries and the spread of monthly totals."
      next={{ to: '/compare', name: 'View comparative analysis' }}
    >
      <Filters withPeriod={false} />
      <NoData result={statistics} notes={ledger?.notes}>
        Import a ledger to calculate these statistics.
      </NoData>
      <PanelGrid>
        <Panel
          size={16}
          title="Correlation between monthly totals"
          note="1.00 means two measures move together. −1.00 means they move in opposite directions."
        >
          {measures.length > 1 ? (
            <Correlations measures={measures} pairs={result?.correlations} />
          ) : (
            <EmptyPanel title="Not available">At least two kinds of entries are needed to compare them.</EmptyPanel>
          )}
        </Panel>
        <Panel size={10} title="Interpretation" note="Generated from the figures on this page">
          {result?.interpretation.length ? (
            <ul className="observations">
              {result.interpretation.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <EmptyPanel title={result ? 'Not available' : undefined}>
              What the correlations suggest is described here in plain words.
            </EmptyPanel>
          )}
          <p className="muted">Correlation indicates that measures move together. It does not establish cause.</p>
        </Panel>
        <Panel title="Unusual cost entries" note="Costs more than twice the typical amount are flagged for checking.">
          {result?.unusual.length > 0 ? (
            <UnusualCosts entries={result.unusual} first={months[0]} last={months.at(-1)} />
          ) : (
            <EmptyPanel title={result ? 'Nothing stands out' : undefined}>
              {result
                ? 'No cost is more than twice the typical amount for its account, segment and region.'
                : 'Each flagged cost is a dot here, higher where it is further from the typical amount.'}
            </EmptyPanel>
          )}
          {result?.unusual.length > 0 && (
            <>
              <Table
                sortable
                label="Flagged cost entries"
                minWidth={820}
                columns={[
                  { name: 'Date' },
                  { name: 'Account' },
                  { name: 'Segment' },
                  { name: 'Region' },
                  { name: 'Row in file', number: true },
                  { name: 'Amount', number: true },
                  { name: 'Typical amount', number: true },
                  { name: 'Multiple', number: true },
                ]}
                rows={result.unusual.map((entry) => ({
                  id: entry.row_number,
                  name: shortDate(entry.date),
                  cells: [
                    entry.account,
                    groupName(entry.segment),
                    groupName(entry.region),
                    count(entry.row_number),
                    exactRupees(entry.amount),
                    rupees(entry.typical),
                    `${entry.times.toFixed(1)}×`,
                  ],
                  sort: [
                    entry.date,
                    entry.account,
                    groupName(entry.segment),
                    groupName(entry.region),
                    entry.row_number,
                    entry.amount,
                    entry.typical,
                    entry.times,
                  ],
                }))}
              />
              {result.unusual_count > result.unusual.length && (
                <p className="muted table-note">{`The ${count(result.unusual.length)} largest of ${count(result.unusual_count)} flagged entries are shown.`}</p>
              )}
            </>
          )}
        </Panel>
        <Panel
          title="Statistical summary of monthly totals"
          note={
            months.length
              ? `In rupees, over ${count(months.length)} ${months.length === 1 ? 'month' : 'months'} from ${monthName(months[0])} to ${monthName(months.at(-1))}`
              : 'In rupees'
          }
        >
          <Table
            label="Statistical summary of monthly totals"
            minWidth={900}
            columns={[
              { name: 'Account' },
              { name: 'Mean', number: true },
              { name: 'Median', number: true },
              { name: 'Standard deviation', number: true },
              { name: 'Lowest month', number: true },
              { name: 'Highest month', number: true },
            ]}
            rows={(result?.summary ?? []).map((row) => ({
              id: row.line,
              name: nameOf(row.line),
              total: row.line === 'netProfit',
              cells: [
                rupees(row.mean),
                rupees(row.median),
                rupees(row.deviation),
                extreme(row.lowest, row.lowest_month),
                extreme(row.highest, row.highest_month),
              ],
            }))}
            empty="Revenue, each cost and net profit get a row here."
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
