import { useState } from 'react'
import { askQuestion } from '../api.js'
import { COSTS, inUse, runningTotal, testChange } from '../lib/figures.js'
import { rupees } from '../lib/format.js'
import { currentYear, firstMonth, monthLabels, monthName, periodName, yearBefore } from '../lib/period.js'
import { fixSummary, problemName } from '../lib/quality.js'
import { AskBar } from '../parts/AskBar.jsx'
import { Button } from '../parts/Button.jsx'
import { Chart } from '../parts/Chart.jsx'
import { Donut } from '../parts/Donut.jsx'
import { EmptyPanel, NoData, Value } from '../parts/Empty.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { Filters } from '../parts/Filters.jsx'
import { KeyFigure, MonthBars } from '../parts/KeyFigure.jsx'
import { MonthCalendar } from '../parts/MonthCalendar.jsx'
import { Observations } from '../parts/Observations.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { ProfitGrid } from '../parts/ProfitGrid.jsx'
import { Stepper } from '../parts/Stepper.jsx'
import { scopeName, useFigures, useShared } from '../state.js'

const QUESTIONS = ['Why did profit change?', 'What if salaries fall 10%?', 'Which month sold the most?']

const MORE_FIGURES = [
  ['grossProfit', 'Revenue less cost of goods sold'],
  ['expenses', 'All costs, including finance cost and tax'],
  ['operatingCosts', 'Salaries, marketing, rent, logistics, technology and other running costs'],
  ['netMargin', 'Net profit as a share of revenue'],
  ['revenueGrowth', 'Change in revenue from the previous year'],
  ['roi', 'Net profit as a share of invested capital'],
]

/** Stands beside every figure that hasn't happened. */
const Hypothetical = () => <p className="small-print">Answers about the future are purely hypothetical.</p>

function TestAChange({ now }) {
  const { ledger } = useShared()
  const [account, setAccount] = useState('salaries')
  const [change, setChange] = useState(0)
  const result = testChange(now, account, change)
  const move = result === null ? null : result - now.netProfit
  return (
    <Panel size={7} title={<label htmlFor="account">Test a change</label>} note="Raise or lower one amount.">
      <select
        id="account"
        className="field"
        value={account}
        onChange={(event) => {
          setAccount(event.target.value)
          setChange(0)
        }}
      >
        <option value="revenue">Revenue</option>
        {inUse(COSTS, ledger).map((cost) => (
          <option key={cost.id} value={cost.id}>
            {cost.name}
          </option>
        ))}
      </select>
      <Stepper value={change} onChange={setChange} label="Size of the change" />
      <div className="result" aria-live="polite">
        Net profit would be
        <b className={result < 0 ? 'loss' : ''}>
          <Value>{rupees(result)}</Value>
        </b>
        {move !== null &&
          (Math.round(move) === 0
            ? 'The same as now. Other amounts stay as they are.'
            : `${rupees(Math.abs(move))} ${move > 0 ? 'more' : 'less'} than now. Other amounts stay as they are.`)}
        {now && result === null && 'There are no such entries in this period.'}
        {result !== null && <Hypothetical />}
      </div>
    </Panel>
  )
}

/** Every cost and what is left, as bars on the same scale. */
function CostBars({ now }) {
  const { ledger } = useShared()
  const rows = [...inUse(COSTS, ledger), { id: 'netProfit', name: 'Net profit' }]
  const most = Math.max(1, ...rows.map(({ id }) => Math.abs(now?.[id] ?? 0)))
  return (
    <div className="costs">
      {rows.map(({ id, name }) => (
        <ExplainButton key={id} figure={id} className="cost">
          <span>{name}</span>
          <span className="track">
            <span
              className={id === 'netProfit' ? (now?.[id] < 0 ? 'loss' : 'gain') : ''}
              style={{ width: `${(100 * Math.abs(now?.[id] ?? 0)) / most}%` }}
            />
          </span>
          <span>
            <Value>{rupees(now?.[id])}</Value>
          </span>
        </ExplainButton>
      ))}
    </div>
  )
}

function Fixes({ result }) {
  if (!result) return <EmptyPanel>Duplicates removed, dates converted and other corrections are listed here.</EmptyPanel>
  if (!result.fixes.length) {
    return (
      <div className="actions fixes">
        <p className="muted">
          No treatment changes these entries. Data quality shows any duplicates, gaps or odd values that are still open.
        </p>
        <Button to="/data-quality">Review data quality</Button>
      </div>
    )
  }
  return (
    <div className="actions fixes">
      <ul>
        {result.fixes.map((fix) => (
          <li key={fix.id}>
            <strong>{fixSummary(fix)}</strong>
            <span className="muted">{problemName(fix.problem)}</span>
          </li>
        ))}
      </ul>
      <Button to="/data-quality">Review data quality</Button>
    </div>
  )
}

export default function Overview() {
  const { period, setPeriod, ledger, scope, query, openFigure } = useShared()
  const figures = useFigures()
  const result = figures.data
  const months = result?.months ?? []
  const labels = monthLabels(months.map(({ month }) => month))
  const monthly = (figure, when = 'now') => months.map((month) => month[when]?.[figure] ?? null)
  const hasBefore = months.some(({ before }) => before)
  const thisYear = periodName(period)
  const lastYear = periodName(yearBefore(period))
  const explainMonth = (figure) => (i) =>
    months[i].now && openFigure(figure, { period: { start: months[i].month, months: 1 } })

  async function answer(question) {
    if (!ledger) return 'There is no ledger to answer from yet. Import one, then ask again.'
    const { text, points, notes, future, scope: about } = await askQuestion(ledger.id, query, question)
    return (
      <>
        <p>{text}</p>
        {future && <Hypothetical />}
        {points.length > 0 && (
          <ul>
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
        {about && (
          <ExplainButton
            figure={about.figure}
            part={{
              period: { start: about.start, months: about.length },
              segment: about.segment,
              region: about.region,
            }}
            className="link"
          >
            {future ? 'Explain the figure this starts from' : 'Explain this figure'}
          </ExplainButton>
        )}
        {notes.length > 0 && (
          <div className="small-print">
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        )}
      </>
    )
  }

  return (
    <div className="screen">
      <title>Overview | DataLens</title>
      <h1 className="sr-only">Executive overview</h1>
      <div className="shell" aria-busy={figures.loading}>
        <Filters />
        <NoData result={figures} notes={result?.notes} empty={result && !result.active.length}>
          Import a ledger to fill this screen with your own figures.
        </NoData>
        <PanelGrid>
          {[
            ['revenue', 'Income from sales'],
            ['netProfit', 'Revenue less every cost'],
          ].map(([figure, note]) => (
            <Panel key={figure} size={7} className="half">
              <KeyFigure figure={figure} result={result} note={note}>
                {result ? (
                  <MonthBars figure={figure} months={months} nameOf={monthName} />
                ) : (
                  <div className="baseline" aria-hidden="true" />
                )}
              </KeyFigure>
            </Panel>
          ))}
          <Panel size={5}>
            <MonthCalendar
              period={period}
              onChange={setPeriod}
              first={ledger?.first ?? firstMonth(currentYear() - 1)}
              final={ledger?.last ?? firstMonth(currentYear()) + 11}
            />
          </Panel>
          <TestAChange now={result?.now} />

          <Panel size={11} title="Where the money goes" note="Select a line to see the entries behind it.">
            <CostBars now={result?.now} />
          </Panel>
          <Panel size={8} title="Net profit by segment and region" note="Brighter means higher. Red means a loss.">
            <ProfitGrid grid={result?.grid} />
          </Panel>
          <Panel size={7} title="Ask your ledger" className="wide">
            <AskBar
              key={ledger?.id}
              examples={QUESTIONS}
              hint="Ask about a month, segment, region or cost, compare two of them, or ask about next year."
              answer={answer}
            />
          </Panel>

          <Panel title="What DataLens fixed in these entries">
            <Fixes result={result} />
          </Panel>
        </PanelGrid>

        <div className="strip">
          {MORE_FIGURES.map(([figure, note]) => (
            <section key={figure} className="panel">
              <KeyFigure figure={figure} result={result} note={note} />
            </section>
          ))}
        </div>

        <PanelGrid>
          <Panel size={10} title="Key observations" note="Generated from the figures on this page">
            <Observations result={result} />
          </Panel>
          <Panel size={16} title="Revenue and total expenses by month" note={scopeName(scope)}>
            {result ? (
              <Chart
                label="Revenue and total expenses by month"
                across="Month"
                labels={labels}
                series={[
                  { name: 'Revenue', kind: 'bar', color: 'var(--chart-main)', values: monthly('revenue'), labelled: 'peaks' },
                  { name: 'Total expenses', kind: 'bar', color: 'var(--chart-second)', values: monthly('expenses') },
                ]}
                onPick={explainMonth('revenue')}
                pickHint="Select a month to see its revenue entries."
              />
            ) : (
              <EmptyPanel>Each month gets a pair of bars here.</EmptyPanel>
            )}
          </Panel>
          <Panel
            size={16}
            title="Cumulative revenue"
            note={
              result && !hasBefore
                ? 'Running total. The ledger has no entries for the year before.'
                : 'Running total, compared with the same months of the previous year'
            }
          >
            {result ? (
              <Chart
                label="Cumulative revenue"
                across="Month"
                labels={labels}
                series={[
                  {
                    name: thisYear,
                    kind: 'area',
                    color: 'var(--chart-accent)',
                    values: runningTotal(monthly('revenue')),
                  },
                  ...(hasBefore
                    ? [
                        {
                          name: lastYear,
                          kind: 'line',
                          dashed: true,
                          color: 'var(--chart-before)',
                          values: runningTotal(monthly('revenue', 'before')),
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <EmptyPanel>Revenue adds up month by month here.</EmptyPanel>
            )}
          </Panel>
          <Panel size={10} title="Operating cost distribution" note={scopeName(scope)}>
            {result ? (
              <Donut
                label="Operating cost distribution"
                total="Operating costs"
                parts={COSTS.slice(1, 7).map(({ id, name }) => ({ id, name, value: result.now[id] }))}
                onPick={(id) => openFigure(id)}
              />
            ) : (
              <EmptyPanel>Each operating cost is shown here as a share of the total.</EmptyPanel>
            )}
          </Panel>
        </PanelGrid>
      </div>
    </div>
  )
}
