// What each figure means and how it is worked out. "Explain this figure" reads from here.
// A step is [sign, line].

export const COSTS = [
  { id: 'goods', name: 'Cost of goods sold', meaning: 'What the business paid for the goods it sold.' },
  { id: 'salaries', name: 'Salaries', meaning: 'Pay for everyone the business employs.' },
  { id: 'marketing', name: 'Marketing', meaning: 'Advertising and promotion.' },
  { id: 'rent', name: 'Rent and utilities', meaning: 'Premises, electricity, water and similar bills.' },
  { id: 'logistics', name: 'Logistics', meaning: 'Storing goods and delivering them.' },
  { id: 'technology', name: 'Technology', meaning: 'Software, equipment and technical services.' },
  { id: 'finance', name: 'Finance cost', meaning: 'Interest and other charges on borrowed money.' },
  { id: 'tax', name: 'Income tax', meaning: 'Tax on the profit of the business.' },
]

const less = (costs) => costs.map((cost) => ['−', cost.name])
const total = (costs) => costs.map((cost, i) => [i ? '+' : '', cost.name])
const running = COSTS.slice(1, 6)

export const FIGURES = {
  revenue: {
    name: 'Total revenue',
    meaning: 'All the income from sales in the period.',
    steps: [],
  },
  expenses: {
    name: 'Total expenses',
    meaning: 'Every cost of the business, from goods and salaries to finance cost and tax.',
    steps: total(COSTS),
  },
  operatingCosts: {
    name: 'Total operating costs',
    meaning: 'The cost of running the business, before finance cost and tax.',
    steps: total(running),
  },
  grossProfit: {
    name: 'Gross profit',
    meaning: 'What remains from sales after paying for the goods sold.',
    steps: [['', 'Revenue'], ...less(COSTS.slice(0, 1))],
  },
  operatingProfit: {
    name: 'Operating profit',
    meaning: 'What remains after paying for goods and the cost of running the business.',
    steps: [['', 'Revenue'], ...less(COSTS.slice(0, 6))],
  },
  netProfit: {
    name: 'Net profit',
    meaning: 'What the business keeps after every cost, including finance cost and tax.',
    steps: [['', 'Revenue'], ...less(COSTS)],
  },
  netMargin: {
    name: 'Net profit margin',
    meaning: 'How much of every ₹100 of sales remains as net profit.',
    steps: [
      ['', 'Net profit'],
      ['÷', 'Revenue'],
      ['×', '100'],
    ],
  },
  revenueGrowth: {
    name: 'Revenue growth',
    meaning: 'How much sales income changed from the same months of the previous year.',
    steps: [
      ['', 'Revenue, this period'],
      ['−', 'Revenue, same months last year'],
      ['÷', 'Revenue, same months last year'],
      ['×', '100'],
    ],
  },
  roi: {
    name: 'Return on investment (ROI)',
    meaning:
      'What the business earns on the money put into it. The ledger needs an invested capital column for this figure.',
    steps: [
      ['', 'Net profit'],
      ['÷', 'Invested capital'],
      ['×', '100'],
    ],
  },
  ...Object.fromEntries(COSTS.map(({ id, name, meaning }) => [id, { name, meaning, steps: [] }])),
}

/** The profit and loss statement, line by line. Totals are shown in bold. */
export const STATEMENT = [
  { id: 'revenue', name: 'Revenue', total: true },
  { id: 'goods', name: 'Cost of goods sold' },
  { id: 'grossProfit', name: 'Gross profit', total: true },
  ...running.map(({ id, name }) => ({ id, name })),
  { id: 'operatingCosts', name: 'Total operating costs', total: true },
  { id: 'operatingProfit', name: 'Operating profit', total: true },
  { id: 'finance', name: 'Finance cost' },
  { id: 'tax', name: 'Income tax' },
  { id: 'netProfit', name: 'Net profit', total: true },
]
