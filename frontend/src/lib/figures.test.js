import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STATEMENT, growth, inUse, runningTotal, testChange, waterfall } from './figures.js'

const now = { revenue: 1000, goods: 400, grossProfit: 600, salaries: 150, operatingCosts: 150, operatingProfit: 450, tax: 50, netProfit: 400 }

test('a change to one amount', () => {
  assert.equal(testChange(now, 'salaries', -10), 415)
  assert.equal(testChange(now, 'revenue', 10), 500)
  assert.equal(testChange(now, 'rent', 10), null)
  assert.equal(testChange(null, 'revenue', 10), null)
})

test('growth', () => {
  assert.equal(growth(150, 100), 50)
  assert.equal(growth(150, 0), null)
  assert.equal(growth(150, -100), null)
  assert.equal(growth(null, 100), null)
})

test('a running total keeps gaps', () => assert.deepEqual(runningTotal([2, 3, null, 4]), [2, 5, null, 9]))

test('each step of the waterfall starts where the last one ended', () => {
  const steps = waterfall(now, STATEMENT).map(({ id, range }) => [id, ...range])
  assert.deepEqual(steps, [
    ['revenue', 0, 1000],
    ['goods', 600, 1000],
    ['grossProfit', 0, 600],
    ['salaries', 450, 600],
    ['operatingProfit', 0, 450],
    ['tax', 400, 450],
    ['netProfit', 0, 400],
  ])
})

test('a loss goes below zero', () => {
  const steps = waterfall({ revenue: 100, salaries: 150, netProfit: -50 }, STATEMENT)
  assert.deepEqual(steps.map((step) => step.range), [[0, 100], [-50, 100], [-50, 0]])
})

test('other operating costs appear only when the ledger has some', () => {
  assert.ok(!inUse(STATEMENT, { lines: ['rent'] }).some(({ id }) => id === 'other'))
  assert.ok(inUse(STATEMENT, { lines: ['other'] }).some(({ id }) => id === 'other'))
})
