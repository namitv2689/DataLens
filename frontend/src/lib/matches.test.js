import assert from 'node:assert/strict'
import { test } from 'node:test'
import { metricRows } from './matches.js'

const statuses = (file, accounts) => metricRows(file, accounts).map((row) => row.status)

test('metrics wait for a file and its matches', () => {
  assert.ok(statuses(null).every((status) => status === 'No file'))
  assert.ok(statuses({ columns: [], matches: null }).every((status) => status === 'Match columns first'))
})

test('metrics say which column is missing, also when a match is the first column', () => {
  const file = { columns: [], matches: { date: 0, account: 1, amount: 2 } }
  assert.deepEqual(statuses(file, [{ account: 'Capital', line: 'capital' }]), [
    'Columns found',
    'Columns found',
    'Columns found',
    'Needs segment',
    'Needs region',
    'Account found',
  ])
  assert.equal(statuses(file, []).at(-1), 'Needs invested capital')
})
