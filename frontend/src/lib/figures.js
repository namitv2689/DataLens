// What each figure means and how it is worked out. "Explain this figure" reads from here.
// The ids match backend/figures.py. A step is { sign, figure, name? }, or { sign, text } for a plain
// number. `earlier` takes the figure from the same months of the previous year.

import { percent, rupees } from './format.js'

export const COSTS = [
  { id: 'goods', name: 'Cost of goods sold', meaning: 'What the business paid for the goods it sold.' },
  { id: 'salaries', name: 'Salaries', meaning: 'Pay for everyone the business employs.' },
  { id: 'marketing', name: 'Marketing', meaning: 'Advertising and promotion.' },
  { id: 'rent', name: 'Rent and utilities', meaning: 'Premises, electricity, water and similar bills.' },
  { id: 'logistics', name: 'Logistics', meaning: 'Storing goods and delivering them.' },
  { id: 'technology', name: 'Technology', meaning: 'Software, equipment and technical services.' },
  {
    id: 'other',
    name: 'Other operating costs',
    meaning: 'Costs of running the business that fit no other line.',
    optional: true,
  },
  { id: 'finance', name: 'Finance cost', meaning: 'Interest and other charges on borrowed money.' },
  { id: 'tax', name: 'Income tax', meaning: 'Tax on the profit of the business.' },
]

const running = COSTS.slice(1, 7)
const less = (costs) => costs.map(({ id }) => ({ sign: '−', figure: id }))
const total = (costs) => costs.map(({ id }, i) => ({ sign: i ? '+' : '', figure: id }))
const outOf100 = { sign: '×', text: '100' }

export const FIGURES = {
  revenue: {
    name: 'Total revenue',
    meaning: 'All the income from sales in the period, less anything returned.',
    steps: [],
    rising: 'good',
  },
  expenses: {
    name: 'Total expenses',
    meaning: 'Every cost of the business, from goods and salaries to finance cost and tax.',
    steps: total(COSTS),
    rising: 'bad',
  },
  operatingCosts: {
    name: 'Total operating costs',
    meaning: 'The cost of running the business, before finance cost and tax.',
    steps: total(running),
    rising: 'bad',
  },
  grossProfit: {
    name: 'Gross profit',
    meaning: 'What remains from sales after paying for the goods sold.',
    steps: [{ sign: '', figure: 'revenue' }, ...less(COSTS.slice(0, 1))],
    rising: 'good',
  },
  operatingProfit: {
    name: 'Operating profit',
    meaning: 'What remains after paying for goods and the cost of running the business.',
    steps: [{ sign: '', figure: 'revenue' }, ...less(COSTS.slice(0, 7))],
    rising: 'good',
  },
  netProfit: {
    name: 'Net profit',
    meaning: 'What the business keeps after every cost, including finance cost and tax.',
    steps: [{ sign: '', figure: 'revenue' }, ...less(COSTS)],
    rising: 'good',
  },
  netMargin: {
    name: 'Net profit margin',
    meaning: 'How much of every ₹100 of sales remains as net profit.',
    steps: [{ sign: '', figure: 'netProfit' }, { sign: '÷', figure: 'revenue' }, outOf100],
    inPercent: true,
    rising: 'good',
  },
  revenueGrowth: {
    name: 'Revenue growth',
    meaning: 'How much sales income changed from the same months of the previous year.',
    steps: [
      { sign: '', figure: 'revenue', name: 'Revenue, this period' },
      { sign: '−', figure: 'revenue', name: 'Revenue, same months last year', earlier: true },
      { sign: '÷', figure: 'revenue', name: 'Revenue, same months last year', earlier: true },
      outOf100,
    ],
    inPercent: true,
  },
  roi: {
    name: 'Return on investment (ROI)',
    meaning:
      'What the business earned in the period on all the money put into it so far. The ledger needs entries in an Invested capital account for this figure.',
    steps: [
      { sign: '', figure: 'netProfit' },
      { sign: '÷', figure: 'capital', name: 'Invested capital' },
      outOf100,
    ],
    inPercent: true,
    rising: 'good',
  },
  ...Object.fromEntries(
    COSTS.map(({ id, name, meaning }) => [id, { name, meaning, steps: [], rising: 'bad' }]),
  ),
}

/** Writes a figure as rupees or a percentage, whichever it is. */
export const writeFigure = (figure, value) => (FIGURES[figure].inPercent ? percent : rupees)(value)

/** The profit and loss statement, line by line. Totals are shown in bold. */
export const STATEMENT = [
  { id: 'revenue', name: 'Revenue', total: true },
  { id: 'goods', name: 'Cost of goods sold' },
  { id: 'grossProfit', name: 'Gross profit', total: true },
  ...running.map(({ id, name, optional }) => ({ id, name, optional })),
  { id: 'operatingCosts', name: 'Total operating costs', total: true },
  { id: 'operatingProfit', name: 'Operating profit', total: true },
  { id: 'finance', name: 'Finance cost' },
  { id: 'tax', name: 'Income tax' },
  { id: 'netProfit', name: 'Net profit', total: true },
]

/** Leaves out "Other operating costs" unless the ledger has any. */
export const inUse = (lines, ledger) => lines.filter(({ id, optional }) => !optional || ledger?.lines.includes(id))

/** Net profit after one amount moves by some percent and everything else stays the same. */
export function testChange(now, account, change) {
  if (typeof now?.netProfit !== 'number' || typeof now[account] !== 'number') return null
  const move = (now[account] * change) / 100
  return now.netProfit + (account === 'revenue' ? move : -move)
}

/** The change in percent, or null when there is nothing sensible to compare with. */
export function growth(now, before) {
  if (typeof now !== 'number' || typeof before !== 'number' || before <= 0) return null
  return (100 * (now - before)) / before
}

/** [2, 3, null, 4] becomes [2, 5, null, 9] */
export function runningTotal(values) {
  let sum = 0
  return values.map((value) => (typeof value === 'number' ? (sum += value) : null))
}

/** The bars that step down from revenue to net profit, as [from, to]. */
export function waterfall(now, lines) {
  let level = 0
  return lines
    .filter(({ id }) => id !== 'operatingCosts' && typeof now[id] === 'number')
    .map(({ id, name, total: isTotal }) => {
      const value = now[id]
      const from = isTotal ? 0 : level
      const to = isTotal ? value : level - value
      level = to
      return { id, name, value, isTotal: Boolean(isTotal), range: [Math.min(from, to), Math.max(from, to)] }
    })
}
