import { useState } from 'react'
import { COSTS } from '../lib/figures.js'
import { MONTHS, periodName } from '../lib/period.js'
import { AskBar } from '../parts/AskBar.jsx'
import { EmptyPanel, NoData, Value } from '../parts/Empty.jsx'
import { EmptyChart } from '../parts/EmptyChart.jsx'
import { ExplainButton } from '../parts/ExplainButton.jsx'
import { Filters } from '../parts/Filters.jsx'
import { KeyFigure } from '../parts/KeyFigure.jsx'
import { MonthCalendar } from '../parts/MonthCalendar.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Stepper } from '../parts/Stepper.jsx'
import { useShared } from '../state.js'

const QUESTIONS = ['Why did profit change this year?', 'What if salaries fall 10%?', 'Which month sold the most?']

const MORE_FIGURES = [
  ['grossProfit', 'Revenue less cost of goods sold'],
  ['expenses', 'All costs, including finance cost and tax'],
  ['operatingCosts', 'Salaries, marketing, rent, logistics, technology'],
  ['netMargin', 'Net profit as a share of revenue'],
  ['revenueGrowth', 'Change in revenue from the previous year'],
  ['roi', 'Net profit as a share of invested capital'],
]

function TestAChange() {
  const [account, setAccount] = useState('salaries')
  const [change, setChange] = useState(0)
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
        {COSTS.map((cost) => (
          <option key={cost.id} value={cost.id}>
            {cost.name}
          </option>
        ))}
      </select>
      <Stepper value={change} onChange={setChange} label="Size of the change" />
      <div className="result">
        Net profit would be
        <b>
          <Value />
        </b>
      </div>
    </Panel>
  )
}

export default function Overview() {
  const { period, setPeriod } = useShared()
  const scope = `${periodName(period)}, all segments, all regions`
  return (
    <div className="screen">
      <title>Overview | DataLens</title>
      <h1 className="sr-only">Executive overview</h1>
      <div className="shell">
        <Filters />
        <NoData>Import a ledger to fill this screen with your own figures.</NoData>
        <PanelGrid>
          <Panel size={7} className="half">
            <KeyFigure figure="revenue" note="Income from sales" />
            <div className="baseline" aria-hidden="true" />
          </Panel>
          <Panel size={7} className="half">
            <KeyFigure figure="netProfit" note="Revenue less every cost" />
            <div className="baseline" aria-hidden="true" />
          </Panel>
          <Panel size={5}>
            <MonthCalendar period={period} onChange={setPeriod} />
          </Panel>
          <TestAChange />

          <Panel size={11} title="Where the money goes">
            <div className="costs">
              {[...COSTS, { id: 'netProfit', name: 'Net profit' }].map(({ id, name }) => (
                <ExplainButton key={id} figure={id} className="cost">
                  <span>{name}</span>
                  <span className="track" />
                  <Value />
                </ExplainButton>
              ))}
            </div>
          </Panel>
          <Panel size={8} title="Net profit by segment and region">
            <EmptyPanel>Each segment and region in your ledger gets a square here, brighter where profit is higher.</EmptyPanel>
          </Panel>
          <Panel size={7} title="Ask your ledger" className="wide">
            <AskBar
              examples={QUESTIONS}
              hint="Ask about a month, segment, region or cost."
              answer={() => 'There is no ledger to answer from yet. Import one, then ask again.'}
            />
          </Panel>

          <Panel title="What DataLens fixed in these entries">
            <EmptyPanel>Duplicates removed, dates converted and other corrections are listed here.</EmptyPanel>
          </Panel>
        </PanelGrid>

        <div className="strip">
          {MORE_FIGURES.map(([figure, note]) => (
            <section key={figure} className="panel">
              <KeyFigure figure={figure} note={note} />
            </section>
          ))}
        </div>

        <PanelGrid>
          <Panel size={10} title="Key observations" note="Generated from the figures on this page">
            <EmptyPanel>The main changes in the period are described here in plain words.</EmptyPanel>
          </Panel>
          <Panel size={16} title="Revenue and total expenses by month" note={scope}>
            <EmptyChart label="Revenue and total expenses by month" unit="₹ lakh" across="Month" labels={MONTHS} />
          </Panel>
          <Panel size={16} title="Cumulative revenue growth" note="Running total, compared with the same months of the previous year">
            <EmptyChart label="Cumulative revenue growth" unit="₹ lakh" across="Month" labels={MONTHS} />
          </Panel>
          <Panel size={10} title="Operating cost distribution" note={scope}>
            <EmptyPanel>Each operating cost is shown here as a share of the total.</EmptyPanel>
          </Panel>
        </PanelGrid>
      </div>
    </div>
  )
}
