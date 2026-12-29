import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { chartUnit, inUnit, onAxis, percent, rupees } from '../lib/format.js'
import { Table } from './Table.jsx'

const GRID = { stroke: 'var(--chart-grid)', vertical: false }
const TICK = { fill: 'var(--muted)', fontSize: 13 }
const LABEL = { fill: 'var(--ink)', fontSize: 13, fontWeight: 500 }
const AXIS = 52
const MARGIN = 14
const isNumber = (value) => typeof value === 'number'

const BAR_CURSOR = { stroke: 'var(--hover)', strokeWidth: 36 }

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The parts around every chart: the unit, a legend, the axis name and the same figures as a table. */
export function ChartFrame({ label, unit, across, legend = [], table, height = 240, minWidth, hint, places, onPick, children }) {
  /** Finds the place under a click or a tap. A tap comes too early for the chart to know it itself. */
  function pick(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const place = Math.floor(((event.clientX - box.left - AXIS) / (box.width - AXIS - MARGIN)) * places)
    if (place >= 0 && place < places) onPick(place)
  }
  return (
    <div className="chart-box">
      <div className="chart-top">
        <span>{unit}</span>
        {legend.length > 1 && (
          <ul className="legend">
            {legend.map(({ name, color, dashed, kind }) => (
              <li key={name}>
                <span className={`key ${kind ?? ''} ${dashed ? 'dashed' : ''}`} style={{ '--color': color }} />
                {name}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="scroll">
        <figure className="chart" aria-label={label} style={{ minWidth }}>
          <div className={onPick ? 'pickable' : ''} onClick={onPick && pick}>
            <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 600, height }}>
              {children}
            </ResponsiveContainer>
          </div>
          <figcaption>{across}</figcaption>
        </figure>
      </div>
      {hint}
      {table && (
        <details className="chart-table">
          <summary>View as table</summary>
          {table}
        </details>
      )}
    </div>
  )
}

/** The box that follows the pointer. rows: [{ name, value, color }] */
export function Tip({ title, rows, note }) {
  return (
    <div className="tip">
      <strong>{title}</strong>
      {rows.map(({ name, value, color }) => (
        <div key={name}>
          {color && <span className="key" style={{ '--color': color }} />}
          <span>{name}</span>
          <b>{value}</b>
        </div>
      ))}
      {note && <p>{note}</p>}
    </div>
  )
}

/** Writes a name under its bar, over as many lines as it needs. */
function WrappedTick({ x, y, payload, wide }) {
  const lines = ['']
  for (const word of String(payload.value).split(' ')) {
    if (lines.at(-1) && `${lines.at(-1)} ${word}`.length > wide) lines.push(word)
    else lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim()
  }
  return (
    <text x={x} y={y} textAnchor="middle" {...TICK}>
      {lines.slice(0, 3).map((line, i) => (
        <tspan key={line} x={x} dy={i ? 15 : 12}>
          {line.length > wide + 4 ? `${line.slice(0, wide + 2)}…` : line}
        </tspan>
      ))}
    </text>
  )
}

/** The highest and the lowest value. More labels than that would hide a line. */
function peaks(values) {
  const known = values.filter(isNumber)
  if (known.length < 3) return values.map(isNumber)
  const [low, high] = [Math.min(...known), Math.max(...known)]
  return values.map((value, i) => values.indexOf(value) === i && (value === low || value === high))
}

/**
 * Bars, lines and filled lines over months or names.
 * series: [{ name, values, color, kind: 'bar' | 'line' | 'area', dashed, labelled: 'all' | 'peaks', signed }]
 * A missing value leaves a gap. `signed` paints a value below zero red. `onPick` gets the place that was pressed.
 */
export function Chart({ label, across, labels, series, inPercent, wrap, onPick, pickHint, ...frame }) {
  const unit = inPercent ? null : chartUnit(series.flatMap(({ values }) => values))
  const write = inPercent ? percent : rupees
  const short = (value) => (inPercent ? percent(value) : inUnit(value, unit))
  const shown = series.map(({ values, labelled }) => (labelled === 'peaks' ? peaks(values) : values.map(isNumber)))
  const data = labels.map((name, i) =>
    Object.fromEntries([
      ['name', name],
      ...series.flatMap(({ values, labelled }, s) => [
        [`v${s}`, values[i] ?? null],
        [`l${s}`, labelled && shown[s][i] ? short(values[i]) : ''],
      ]),
    ]),
  )
  const belowZero = series.some(({ values }) => values.some((value) => value < 0))
  const table = (
    <Table
      label={label}
      columns={[{ name: across }, ...series.map(({ name }) => ({ name: inPercent ? name : `${name} (₹)`, number: true }))]}
      rows={labels.map((name, i) => ({ id: name, name, cells: series.map(({ values }) => write(values[i])) }))}
    />
  )
  return (
    <ChartFrame
      label={label}
      unit={inPercent ? '% of revenue' : unit.name}
      across={across}
      legend={series}
      table={table}
      places={labels.length}
      onPick={onPick}
      hint={onPick && pickHint && <p className="muted chart-hint">{pickHint}</p>}
      {...frame}
    >
      <ComposedChart
        data={data}
        margin={{ top: 24, right: MARGIN, bottom: 0, left: 0 }}
        barCategoryGap="22%"
        barGap={2}
      >
        <CartesianGrid {...GRID} />
        <XAxis
          dataKey="name"
          tickLine={false}
          axisLine={{ stroke: 'var(--chart-axis)' }}
          tick={wrap ? <WrappedTick wide={wrap} /> : TICK}
          height={wrap ? 54 : 30}
          padding={series.some(({ kind }) => kind === 'bar') ? undefined : { left: 18, right: 18 }}
          interval={wrap ? 0 : 'equidistantPreserveStart'}
          minTickGap={4}
        />
        <YAxis
          width={AXIS}
          tickLine={false}
          axisLine={false}
          tick={TICK}
          tickFormatter={(value) => (inPercent ? `${onAxis(value, { size: 1 })}%` : onAxis(value, unit))}
        />
        {belowZero && <ReferenceLine y={0} stroke="var(--chart-axis)" />}
        <Tooltip
          cursor={series.some(({ kind }) => kind === 'bar') ? BAR_CURSOR : { stroke: 'var(--chart-axis)' }}
          isAnimationActive={false}
          content={({ active, label: name }) => {
            const at = labels.indexOf(name)
            if (!active || at < 0) return null
            return (
              <Tip
                title={name}
                rows={series.map((one) => ({
                  name: one.name,
                  color: one.color,
                  value: write(one.values[at]) ?? 'No entries',
                }))}
              />
            )
          }}
        />
        {series.map((one, s) => {
          const shared = { key: one.name, dataKey: `v${s}`, name: one.name, isAnimationActive: !calm(), animationDuration: 500 }
          const words = one.labelled && <LabelList dataKey={`l${s}`} position="top" {...LABEL} />
          if (one.kind === 'bar') {
            const { key, ...rest } = shared
            return (
              <Bar
                key={key}
                {...rest}
                fill={one.color}
                maxBarSize={46}
                shape={(bar) => <SignedBar {...bar} fill={one.signed && bar[`v${s}`] < 0 ? 'var(--negative)' : one.color} />}
              >
                {words}
              </Bar>
            )
          }
          const { key, ...rest } = shared
          const line = {
            ...rest,
            stroke: one.color,
            strokeWidth: 2,
            strokeDasharray: one.dashed ? '5 5' : undefined,
            type: 'linear',
            connectNulls: false,
            activeDot: { r: 5, stroke: 'var(--panel-bottom)', strokeWidth: 2, fill: one.color },
          }
          const dot = one.dashed ? false : { r: 3, fill: one.color, strokeWidth: 0 }
          return one.kind === 'area' ? (
            <Area key={key} {...line} dot={dot} fill={one.color} fillOpacity={0.12}>
              {words}
            </Area>
          ) : (
            <Line key={key} {...line} dot={dot}>
              {words}
            </Line>
          )
        })}
      </ComposedChart>
    </ChartFrame>
  )
}

/** A bar with its free end rounded, whichever side of zero it is on. */
function SignedBar({ x, y, width, height, fill, square }) {
  if (![x, y, width, height].every(Number.isFinite) || height === 0) return null
  const [top, tall] = height < 0 ? [y + height, -height] : [y, height]
  return <rect x={x} y={top} width={width} height={tall} rx={square ? 1 : Math.min(3, width / 2, tall / 2)} fill={fill} />
}

const STEP_COLOR = ({ id, isTotal, value }) =>
  id === 'netProfit' ? (value < 0 ? 'var(--negative)' : 'var(--positive)') : isTotal ? 'var(--chart-total)' : 'var(--chart-before-bar)'

/** Steps down from revenue to net profit. `steps` comes from waterfall() in lib/figures.js. */
export function Waterfall({ label, steps, onPick, ...frame }) {
  const unit = chartUnit(steps.map(({ value }) => value))
  // A cost below zero, such as a refund, adds to profit.
  const data = steps.map((step) => ({
    ...step,
    text: step.isTotal ? inUnit(step.value, unit) : `${step.value < 0 ? '+' : ''}${inUnit(-step.value, unit)}`,
  }))
  return (
    <ChartFrame
      label={label}
      unit={unit.name}
      across="Statement line"
      places={steps.length}
      onPick={onPick && ((place) => onPick(steps[place].id))}
      minWidth={steps.length * 78}
      height={300}
      legend={[
        { name: 'Subtotal', color: 'var(--chart-total)' },
        { name: 'Amount deducted', color: 'var(--chart-before-bar)' },
        { name: 'Net profit', color: 'var(--positive)' },
      ]}
      table={
        <Table
          label={label}
          columns={[{ name: 'Statement line' }, { name: 'Amount (₹)', number: true }]}
          rows={steps.map(({ id, name, value, isTotal }) => ({ id, name, total: isTotal, cells: [rupees(value)] }))}
        />
      }
      {...frame}
    >
      <ComposedChart
        data={data}
        margin={{ top: 24, right: MARGIN, bottom: 0, left: 0 }}
        barCategoryGap="16%"
      >
        <CartesianGrid {...GRID} />
        <XAxis
          dataKey="name"
          tickLine={false}
          axisLine={{ stroke: 'var(--chart-axis)' }}
          tick={<WrappedTick wide={11} />}
          height={54}
          interval={0}
        />
        <YAxis width={AXIS} tickLine={false} axisLine={false} tick={TICK} tickFormatter={(value) => onAxis(value, unit)} />
        <ReferenceLine y={0} stroke="var(--chart-axis)" />
        <Tooltip
          cursor={BAR_CURSOR}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const step = active && payload?.[0]?.payload
            return step ? (
              <Tip
                title={step.name}
                rows={[{ name: step.isTotal ? 'Amount' : 'Deducted', value: rupees(step.value), color: STEP_COLOR(step) }]}
              />
            ) : null
          }}
        />
        <Bar
          dataKey="range"
          isAnimationActive={!calm()}
          animationDuration={500}
          shape={(bar) => <SignedBar {...bar} square fill={STEP_COLOR(bar.payload)} />}
        >
          <LabelList dataKey="text" position="top" {...LABEL} />
        </Bar>
      </ComposedChart>
    </ChartFrame>
  )
}
