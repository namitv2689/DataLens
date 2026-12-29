import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canMove, dayByDay, dayName, explainStudent, keptAside, monthOf, readAmount, startingNeed, studentMenu, testPrice } from './student.js'
import { FORMS, firstValues, toEntry } from './studentForms.js'

const view = {
  today: '2027-01-30',
  until: { date: '2027-02-03', name: 'Pocket money', days: 4 },
  settings: { need: null, startup: true },
  living: {
    left: 1000, bills: 150, debts: 200, term: 100, emergency: 50, free: 500, per_day: 125,
    table: { opened: null, opening: 900, came_in: 300, own: -150, for_friends: -50, paid_back: 0, repaid: 0, moved: 0, left: 1000 },
  },
  dues: [
    { kind: 'bill', name: 'Laundry', amount: 150, date: '2027-02-01' },
    { kind: 'debt', name: 'Ishaan', amount: 200, date: '2027-03-01' },
  ],
} // prettier-ignore

test('dates and months', () => {
  assert.equal(dayName('2027-02-01', '2027-01-10'), '1 February')
  assert.equal(dayName('2027-01-01', '2026-12-29'), '1 January 2027')
  assert.equal(monthOf('2027-01'), 'January 2027')
})

test('amounts as people type them', () => {
  assert.equal(readAmount('₹1,200.50 '), 1200.5)
  assert.equal(readAmount('0'), 0)
  assert.equal(readAmount(''), null)
  assert.equal(readAmount('ten'), null)
})

test('My startup leaves the menu only after a no', () => {
  const names = (startup) => studentMenu(startup).map(({ name }) => name)
  assert.deepEqual(names(null), ['Day by day', 'Monthly money', 'My startup', 'Month review'])
  assert.deepEqual(names(true), ['Two pockets', 'Monthly money', 'My startup', 'Month review'])
  assert.deepEqual(names(false), ['Day by day', 'Monthly money', 'Month review'])
})

test('the days end where the free money says', () => {
  const need = 100
  const days = dayByDay(view, need, 0)
  assert.deepEqual(days.map(({ date, left }) => [date, left]), [['2027-01-30', 900], ['2027-01-31', 800], ['2027-02-01', 550], ['2027-02-02', 450]])
  assert.equal(keptAside(view), 350) // the later debt is kept too
  assert.equal(days.at(-1).left - keptAside(view), canMove(view.living.free, need, 4))
  // Exactly the most that can move still lasts, and one rupee more doesn't.
  assert.ok(dayByDay(view, need, 100).every(({ left }) => left >= 350))
  assert.ok(dayByDay(view, need, 101).some(({ left }) => left < 350))
  assert.equal(canMove(100, need, 4), 0)
})

test('the slider starts at what the student can afford', () => {
  assert.equal(startingNeed(view), 120)
  assert.equal(startingNeed({ ...view, settings: { need: 80 } }), 80)
  assert.equal(startingNeed({ settings: { need: null }, living: null }), 0)
})

test('testing a price', () => {
  assert.deepEqual(testPrice({ price: 299, material: 140, delivery: 40, minutes: 30, wage: 80, fixed: 699 }), { each: 119, toCover: 6, hourly: 238, afterTime: 79 })
  assert.equal(testPrice({ price: 100, material: 90, delivery: 10, fixed: 5 }).toCover, null)
  assert.equal(testPrice({ price: 100, material: 0, delivery: 0, minutes: null, wage: 80, fixed: 0 }).afterTime, null)
})

test('the rows of an explanation add up to its figure', () => {
  const add = ({ rows }) => rows.reduce((total, [, amount]) => total + amount, 0)
  for (const [id, extra] of [['left'], ['safe', { need: 100 }]]) {
    const found = explainStudent(id, view, extra)
    assert.equal(add(found), found.value, id)
  }
  assert.equal(add(explainStudent('day', view)), view.living.free)
})

test('a form turns what was typed into an entry', () => {
  const values = firstValues('sale', { product: 4, quantity: 1, isPaid: false }, '2027-01-10', { products: [[4, 'Bag']] })
  assert.equal(values.date, '2027-01-10')
  assert.deepEqual(toEntry('sale', { ...values, customer: 'Meera', due: '2027-01-12' }), {
    product: 4, quantity: 1, price: null, date: '2027-01-10', customer: 'Meera', paid: null, due: '2027-01-12',
  }) // prettier-ignore
  const term = toEntry('term', { ...firstValues('term', null, '2027-01-10'), name: 'Books', amount: '₹1,200', date: '2027-02-01' })
  assert.deepEqual(term, { name: 'Books', amount: 1200, saved: 0, date: '2027-02-01', category: 'Other' })
  assert.equal(toEntry('income', { name: 'x', amount: 'ten', date: '' }).amount, 'ten')
})

test('every form can show a saved entry and give it back unchanged', () => {
  const saved = { name: 'Rent', amount: 500, date: '2027-01-31', every: 'month', category: 'Food' }
  assert.deepEqual(toEntry('bill', firstValues('bill', { id: 1, ...saved }, '2027-01-10')), saved)
  for (const kind of Object.keys(FORMS)) assert.ok(toEntry(kind, firstValues(kind, null, '2027-01-10')), kind)
})

test('an amount for each day is suggested until one is chosen', () => {
  const living = { per_day: 157.4 }
  assert.equal(startingNeed({ settings: { need: null }, living }), 150)
  assert.equal(startingNeed({ settings: { need: 0 }, living }), 150)
  assert.equal(startingNeed({ settings: { need: 90 }, living }), 90)
})

test('small amounts do not add an extra sale', () => {
  assert.equal(testPrice({ price: 10, material: 9.9, delivery: 0, fixed: 300 }).toCover, 3000)
})
