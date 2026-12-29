// The boxes of every form in the student area. `type` is text, money, number, date, choice, tick or friends.
// `when` hides a box until it matters, `optional` marks one that can stay empty.

import { CATEGORIES, readAmount } from './student.js'

const name = (label, hint) => ({ key: 'name', label, type: 'text', hint })
const amount = (label = 'Amount (₹)') => ({ key: 'amount', label, type: 'money' })
const date = (label = 'Date') => ({ key: 'date', label, type: 'date' })
const past = (label = 'Date') => ({ ...date(label), past: true })
const category = { key: 'category', label: 'Category', type: 'choice', options: CATEGORIES.map((one) => [one, one]) }
const every = (options) => ({ key: 'every', label: 'How often', type: 'choice', options })
const EVERY = [
  ['once', 'Once'],
  ['month', 'Every month'],
  ['year', 'Every year'],
]
const product = { key: 'product', label: 'Product', type: 'choice', options: 'products', number: true }

export const FORMS = {
  expected: [
    name('What is it?', 'Pocket money'),
    amount(),
    date('Expected on'),
    every(EVERY),
    { key: 'certain', label: 'I’m certain it will come', type: 'tick', start: true },
  ],
  income: [name('What was it?', 'Pocket money'), amount(), past('Arrived on')],
  expense: [name('What was it?', 'Canteen'), amount(), past(), category, { key: 'shared_with', label: 'Split equally with', type: 'friends' }],
  friend: [name('Friend’s name')],
  payback: [{ key: 'friend', label: 'Friend', type: 'choice', options: 'friends', number: true }, amount('How much they paid (₹)'), past()],
  bill: [name('What is it for?', 'Rent'), amount(), date('Due on'), every(EVERY), category],
  subscription: [name('Which one?', 'Music app'), amount('Your share (₹)'), date('Next payment'), every(EVERY.slice(1)), category],
  debt: [name('Who do you owe?'), { key: 'note', label: 'What for?', type: 'text', optional: true }, amount(), date('Pay back by')],
  term: [name('What is it?', 'Trip home'), amount('Full cost (₹)'), { key: 'saved', label: 'Saved so far (₹)', type: 'money', empty: 0 }, date('Needed by'), category],
  fee: [
    {
      key: 'type',
      label: 'Kind',
      type: 'choice',
      options: [
        ['fee', 'College or hostel fee'],
        ['scholarship', 'Scholarship'],
        ['deposit', 'Deposit that comes back'],
        ['loan', 'Education loan'],
      ],
    },
    name('Name', 'Second half of the year'),
    amount(),
    { ...date('Date'), optional: true },
    { key: 'rate', label: 'Interest a year (%)', type: 'number', optional: true, when: (values) => values.type === 'loan' },
    { key: 'note', label: 'Note', type: 'text', optional: true },
  ],
  product: [
    name('What do you sell?'),
    { key: 'price', label: 'Price of one (₹)', type: 'money' },
    { key: 'material', label: 'Materials for one (₹)', type: 'money', empty: 0 },
    { key: 'delivery', label: 'Sending one (₹)', type: 'money', empty: 0 },
    { key: 'minutes', label: 'Minutes to make one', type: 'number', optional: true },
    { key: 'stocked', label: 'I make these ahead and keep stock', type: 'tick', start: true },
    { key: 'idea', label: 'Only an idea, not on sale yet', type: 'tick', start: false },
  ],
  batch: [
    product,
    { key: 'quantity', label: 'How many you made', type: 'number' },
    { key: 'material', label: 'Materials for one (₹)', type: 'money', optional: true, hint: 'As in the product' },
    past('Made on'),
  ],
  sale: [
    product,
    { key: 'quantity', label: 'How many', type: 'number' },
    { key: 'price', label: 'Price of one (₹)', type: 'money', optional: true, hint: 'As in the product' },
    past('Sold on'),
    { key: 'customer', label: 'Customer', type: 'text', optional: true },
    { key: 'isPaid', label: 'Already paid', type: 'tick', start: true },
    { key: 'paid', label: 'Paid on', type: 'date', past: true, when: (values) => values.isPaid },
    { key: 'due', label: 'To pay by', type: 'date', when: (values) => !values.isPaid },
  ],
  setup: [name('What was it for?', 'First materials'), amount(), past('Paid on')],
  cost: [
    name('What is it for?', 'Stall rent'),
    amount('Each month (₹)'),
    date('First paid on'),
    { key: 'stopped', label: 'Stopped on', type: 'date', optional: true },
  ],
  contribution: [name('Who put it in?'), amount(), past('Put in on'), { key: 'mine', label: 'It was me, from outside my living money', type: 'tick', start: false }],
}

/** What a form shows first: the saved entry, or empty boxes with today's date where that is likely. */
export function firstValues(kind, entry, today, options = {}) {
  const values = {}
  for (const { key, type, past: isPast, start, options: choices, optional } of FORMS[kind]) {
    const saved = entry?.[key]
    if (type === 'tick') values[key] = saved ?? start
    else if (type === 'friends') values[key] = saved ?? []
    else if (saved !== undefined && saved !== null) values[key] = String(saved)
    else if (type === 'date') values[key] = isPast && !optional ? today : ''
    else if (type === 'choice') {
      const list = Array.isArray(choices) ? choices : (options[choices] ?? [])
      values[key] = key === 'category' ? (kind === 'subscription' ? 'Fun' : 'Other') : String(list[0]?.[0] ?? '')
    } else values[key] = ''
  }
  if (kind === 'sale') values.isPaid = entry?.id ? Boolean(entry.paid) : (entry?.isPaid ?? true)
  return values
}

/** Turns what was typed into what the backend saves. */
export function toEntry(kind, values) {
  const entry = {}
  for (const { key, type, when, number, empty } of FORMS[kind]) {
    if (key === 'isPaid') continue
    const value = values[key]
    if (when && !when(values)) entry[key] = null
    else if (type === 'money') entry[key] = readTyped(value, empty)
    else if (type === 'number') entry[key] = readTyped(value)
    else if (type === 'date') entry[key] = value || null
    else entry[key] = number ? Number(value) : value
  }
  return entry
}

/** A word where a number belongs is sent as it is, and the backend then says what to write. */
const readTyped = (text, empty = null) => (text.trim() === '' ? empty : (readAmount(text) ?? text))
