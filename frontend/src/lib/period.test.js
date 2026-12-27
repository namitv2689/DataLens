import assert from 'node:assert/strict'
import { test } from 'node:test'
import { between, currentYear, firstMonth, monthName, periodName, wholeYear, yearBefore } from './period.js'

test('the financial year changes on 1 April', () => {
  assert.equal(currentYear(new Date(2026, 2, 31)), 2025)
  assert.equal(currentYear(new Date(2026, 3, 1)), 2026)
  assert.equal(currentYear(new Date(2027, 0, 15)), 2026)
})

test('periods are named the way a finance team names them', () => {
  const april = firstMonth(2026)
  assert.equal(periodName(wholeYear(2026)), 'FY 2026-27')
  assert.equal(periodName({ start: april + 6, months: 6 }), 'H2 FY 2026-27')
  assert.equal(periodName({ start: april + 9, months: 3 }), 'Q4 FY 2026-27')
  assert.equal(periodName({ start: april + 9, months: 1 }), 'Jan 2027')
  assert.equal(periodName({ start: april + 1, months: 3 }), 'May 2026 to Jul 2026')
  assert.equal(periodName(wholeYear(2099)), 'FY 2099-00')
})

test('the year before keeps the same months', () => {
  assert.equal(periodName(yearBefore(wholeYear(2026))), 'FY 2025-26')
})

test('dragging backwards gives the same period as dragging forwards', () => {
  const april = firstMonth(2026)
  assert.deepEqual(between(april + 4, april + 1), between(april + 1, april + 4))
  assert.equal(monthName(april + 11), 'Mar 2027')
})
