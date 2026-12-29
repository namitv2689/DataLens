import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { groupName, rupees, shortDate } from '../lib/format.js'
import { monthName } from '../lib/period.js'
import { Tip } from './Chart.jsx'

const TICK = { fill: 'var(--muted)', fontSize: 13 }

/** Each flagged cost as a dot: when it was entered, and how many times the typical amount it is. */
export function UnusualCosts({ entries, first, last }) {
  const data = entries.map((entry) => ({ ...entry, when: entry.month + (Number(entry.date.slice(8)) - 1) / 31 }))
  const step = Math.max(3, Math.ceil((last - first + 1) / 24) * 3)
  const ticks = []
  for (let month = first; month <= last; month += step) ticks.push(month)
  const highest = Math.ceil(Math.max(3, ...entries.map(({ times }) => times)) * 1.1)
  const apart = Math.ceil(highest / 6)
  return (
    <div className="chart-box">
      <div className="chart-top">
        <span>Times the typical amount for the same account, segment and region</span>
      </div>
      <div className="scroll">
        <figure className="chart" aria-label="Unusual cost entries" style={{ minWidth: 420 }}>
          <ResponsiveContainer width="100%" height={240} initialDimension={{ width: 600, height: 240 }}>
            <ScatterChart margin={{ top: 14, right: 20, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                type="number"
                dataKey="when"
                domain={[first, last + 1]}
                ticks={ticks}
                interval="preserveStart"
                tick={TICK}
                tickLine={false}
                axisLine={{ stroke: 'var(--chart-axis)' }}
                tickFormatter={(month) => monthName(month).replace(' 20', ' ’')}
              />
              <YAxis
                type="number"
                dataKey="times"
                domain={[0, highest]}
                ticks={Array.from({ length: Math.floor(highest / apart) + 1 }, (_, i) => i * apart)}
                interval={0}
                width={52}
                tick={TICK}
                tickLine={false}
                axisLine={false}
                tickFormatter={(times) => `${times}×`}
              />
              <ReferenceLine
                y={2}
                stroke="var(--chart-before)"
                strokeDasharray="5 5"
                label={{ value: 'Flagged above 2×', position: 'insideBottomRight', fill: 'var(--muted)', fontSize: 13 }}
              />
              <Tooltip
                cursor={false}
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const entry = active && payload?.[0]?.payload
                  return entry ? (
                    <Tip
                      title={`${entry.account}, ${shortDate(entry.date)}`}
                      rows={[
                        { name: 'Amount', value: rupees(entry.amount) },
                        { name: 'Typical amount', value: rupees(entry.typical) },
                        { name: 'Multiple', value: `${entry.times.toFixed(1)}×` },
                      ]}
                      note={`${groupName(entry.segment)}, ${groupName(entry.region)}, row ${entry.row_number}`}
                    />
                  ) : null
                }}
              />
              <Scatter
                data={data}
                isAnimationActive={false}
                shape={({ cx, cy }) => (
                  <circle cx={cx} cy={cy} r={6} fill="var(--chart-accent)" stroke="var(--panel-bottom)" strokeWidth={2} />
                )}
              />
            </ScatterChart>
          </ResponsiveContainer>
          <figcaption>Date of the entry</figcaption>
        </figure>
      </div>
    </div>
  )
}
