import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkFile } from './file.js'

test('CSV and Excel files up to 10 MB are accepted', () => {
  assert.equal(checkFile({ name: 'ledger.csv', size: 1 }), null)
  assert.equal(checkFile({ name: 'LEDGER.XLSX', size: 10 * 1024 * 1024 }), null)
})

test('other files are refused with the reason', () => {
  assert.match(checkFile({ name: 'ledger.csv.pdf', size: 5 }), /can’t be used/)
  assert.match(checkFile({ name: 'ledger.csv', size: 0 }), /empty/)
  assert.match(checkFile({ name: 'ledger.csv', size: 10 * 1024 * 1024 + 1 }), /larger than 10 MB/)
})
