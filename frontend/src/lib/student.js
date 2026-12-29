// The words and the "what if" sums of the student area. The backend works out every other figure.

import { exactRupees, rupees } from './format.js'

export const CATEGORIES = ['Hostel and rent', 'Food', 'Travel', 'Phone and internet', 'Study', 'Fun', 'Other']

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2027-02-01' becomes "1 February", and "1 February 2028" when it isn't in this year. */
export function dayName(iso, today) {
  const [year, month, day] = iso.split('-')
  const name = `${Number(day)} ${MONTHS[month - 1]}`
  return today && today.slice(0, 4) !== year ? `${name} ${year}` : name
}

/** '2027-01' or '2027-01-10' becomes "January 2027" */
export const monthOf = (iso) => `${MONTHS[iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`

/** "₹1,200.50" becomes 1200.5. An empty box and anything that isn't a number become null. */
export function readAmount(text) {
  const plain = String(text).replace(/[₹,\s]/g, '')
  return plain !== '' && Number.isFinite(Number(plain)) ? Number(plain) : null
}

export const several = (number, one, more = `${one}s`) => `${number} ${number === 1 ? one : more}`

export const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0])

/** The menu. My startup is there until the student says no. */
export function studentMenu(startup) {
  return [
    { path: '/student/pockets', name: startup ? 'Two pockets' : 'Day by day' },
    { path: '/student/money', name: 'Monthly money' },
    ...(startup === false ? [] : [{ path: '/student/startup', name: 'My startup' }]),
    { path: '/student/review', name: 'Month review' },
  ]
}

/**
 * An amount to live on each day for a student who hasn't chosen one: what they can afford, in tens.
 * Nobody lives on ₹0, and an earlier version saved it by mistake, so 0 counts as not chosen.
 */
export const startingNeed = ({ settings, living }) => settings.need || Math.max(0, Math.floor((living?.per_day ?? 0) / 10) * 10)

export const canMove = (free, need, days) => Math.max(0, Math.floor(free - need * days + 1e-6))

/** Money that has to stay: what is kept aside, and debts that are due after the next money. */
export function keptAside({ living, dues, until }) {
  const later = dues.filter((due) => due.date >= until.date).reduce((total, due) => total + due.amount, 0)
  return living.term + living.emergency + later
}

/** What is left at the end of each day when `need` is spent daily, bills are paid and `move` has gone out. */
export function dayByDay({ today, until, dues, living }, need, move = 0) {
  let left = living.left - move
  return Array.from({ length: until.days }, (_, i) => {
    const day = new Date(`${today}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + i)
    const date = day.toISOString().slice(0, 10)
    const due = dues.filter((one) => one.date === date)
    left -= need + due.reduce((total, one) => total + one.amount, 0)
    return { date, left, due }
  })
}

/** What one sale leaves, how many pay for the month, and what an hour of work earns. */
export function testPrice({ price, material, delivery, minutes, wage, fixed }) {
  const each = Math.round(100 * (price - material - delivery)) / 100
  return {
    each,
    toCover: each > 0 ? Math.ceil(fixed / each - 1e-9) : null,
    hourly: minutes ? (each * 60) / minutes : null,
    afterTime: minutes && wage ? each - (minutes / 60) * wage : null,
  }
}

const movements = ({ table, on }) => [
  ['Money in', table.came_in],
  ['Your own spending', table.own],
  ['Paid for friends', table.for_friends],
  ['Paid back by friends', table.paid_back],
  ['Repaid to others', table.repaid],
  ...(table.moved ? [[on ? 'Moved to your startup' : 'Moved out earlier', table.moved]] : []),
]

/** The rows from a month's first amount to its last, for the review and for "Explain this figure". */
export const livingRows = (table, on) => [
  [table.opened ? `Started with on ${dayName(table.opened)}` : 'Left from the month before', table.opening],
  ...movements({ table, on }),
]

export const profitRows = (month) => [
  ['Sales, including unpaid', month.sales],
  ['Making what was sold', month.making],
  ['Sending what was sold', month.sending],
  ['Costs every month', month.monthly],
]

/** What "Explain this figure" says: { name, value, meaning, rows, sum }. `value` is null when it isn't known yet. */
export function explainStudent(id, view, extra) {
  const { living, startup, until, today, settings } = view
  const day = dayName(until.date, today)
  const kept = living && [
    ['Living money', living.left],
    [`Bills and subscriptions before ${day}`, -living.bills],
    ['Money you owe', -living.debts],
    [`Term costs: in full before ${day}, or what you saved for later`, -living.term],
    ['Emergency money', -living.emergency],
  ]
  const until_ = until.name
    ? `${until.name} is the next money you marked as certain.`
    : 'You haven’t listed any certain money, so this counts to the end of the month.'
  switch (id) {
    case 'left':
      return {
        name: 'Living money',
        value: living.left,
        meaning: 'The money you have for yourself right now. Money that hasn’t arrived is not in it.',
        rows: livingRows(living.table, settings.startup === true),
      }
    case 'day':
      return {
        name: 'Safe to spend each day',
        value: Math.floor(living.per_day),
        meaning: `Your free money shared equally over the days before ${day}, today included. ${until_}`,
        rows: kept,
        sum: `${exactRupees(living.free)} ÷ ${several(until.days, 'day')}`,
      }
    case 'safe':
      return {
        name: 'The most you can move',
        value: canMove(living.free, extra.need, until.days),
        meaning: `What remains after bills, money you owe, money kept aside and your daily amount. It is never below zero. ${until_}`,
        rows: [...kept, [`${rupees(extra.need)} for ${several(until.days, 'day')}`, -extra.need * until.days]],
      }
    case 'cash': {
      const { table } = startup
      return {
        name: 'Startup cash',
        value: startup.cash,
        meaning: 'Money that has really arrived, less money that has really left. Unpaid sales are not in it.',
        rows: [
          ['You put in, after what you took back', table.mine],
          ['Others put in', table.others],
          ['Sales that are paid', table.sales_paid],
          ['Setup costs', table.setup],
          ['Making stock', table.made],
          ...(table.to_order ? [['Making things to order', table.to_order]] : []),
          ['Sending what was sold', table.sent],
          ['Costs every month so far', table.monthly],
        ],
      }
    }
    case 'profit':
      return {
        name: `Profit in ${monthOf(today)}`,
        value: startup.month.profit,
        meaning:
          'Sales so far this month, less the cost of what was sold and the monthly costs that have come. Setup costs are shown separately.',
        rows: profitRows(startup.month),
      }
    case 'each':
      return {
        name: `Left from each ${extra.product.name}`,
        value: extra.product.price - extra.product.material - extra.product.delivery,
        meaning: 'What one sale adds towards your monthly costs, and then to your profit.',
        rows: [
          ['Price', extra.product.price],
          ['Making it', -extra.product.material],
          ['Sending it', -extra.product.delivery],
        ],
      }
    case 'lasts':
      return {
        name: 'Lasts without sales',
        text: startup.lasts === null ? null : several(startup.lasts.toFixed(1), 'month'),
        meaning: 'How long the cash covers your monthly costs if nothing sells. This is purely hypothetical.',
        rows: [
          ['Startup cash', startup.cash],
          ['Costs every month', startup.fixed],
        ],
        sum: startup.fixed ? `${exactRupees(startup.cash)} ÷ ${exactRupees(startup.fixed)} a month` : null,
      }
  }
}

export const HYPOTHETICAL = 'Answers about the future are purely hypothetical.'

export const RULES = [
  {
    id: 'udyam',
    name: 'Register on Udyam',
    about: 'Free on the government site, for micro and small businesses.',
    link: 'https://udyamregistration.gov.in/',
  },
  {
    id: 'gst',
    name: 'Check whether you need GST',
    about:
      'In most states from ₹40 lakh a year for goods or ₹20 lakh for services. Selling to other states or through some online shops can need it earlier.',
    link: 'https://cleartax.in/s/gst-registration-limits-increased',
  },
  {
    id: 'dpiit',
    name: 'Look at Startup India recognition',
    about: 'For a company, LLP or registered partnership. A one-person business can’t apply.',
    link: 'https://www.startupindia.gov.in/',
  },
  {
    id: 'tax',
    name: 'Check whether to file an income tax return',
    about: 'Under the new tax rules, usually when your income after costs is above ₹4 lakh a year.',
    link: 'https://taxclue.in/guide/income-tax-for-students',
  },
  {
    id: 'fund',
    name: 'Ask your college incubator about grants',
    about: 'Many student programmes take a team with an idea, before there is a company.',
    link: 'https://startupfunds.in/eligibility/student',
  },
]
