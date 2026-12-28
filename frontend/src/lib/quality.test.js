import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cellNote, fixSummary, problemDetail, showField, showSaved } from './quality.js'

test('fields are written the Indian way, and unread ones as they are in the file', () => {
  assert.equal(showField('amount', '1250000', 1250000), '₹12,50,000')
  assert.equal(showField('amount', 'not known', null), 'not known')
  assert.equal(showField('date', '27/12/2026', '2026-12-27'), '27-12-2026')
  assert.equal(showField('region', '', null), null)
})

test('saved values', () => {
  assert.equal(showSaved('date', '2026-12-27'), '27-12-2026')
  assert.equal(showSaved('amount', '50000'), '₹50,000')
  assert.equal(showSaved('amount', '₹24,50,000'), '₹24,50,000')
  assert.equal(showSaved('region', ''), 'Empty')
})

test('summaries', () => {
  assert.equal(fixSummary({ action: 'leave_out', cells: 1 }), 'Left out 1 record')
  assert.equal(fixSummary({ action: 'convert', cells: 40 }), 'Converted 40 values')
})

test('details and notes', () => {
  const overview = { missing: { date: 0, region: 2 }, date_formats: { 'DD-MM-YYYY': 1, 'DD/MM/YYYY': 3 } }
  assert.equal(problemDetail('missing', overview), 'Empty cells: Region 2.')
  assert.equal(problemDetail('date_formats', overview), 'Formats in use: DD/MM/YYYY (3), DD-MM-YYYY (1).')
  assert.equal(problemDetail('unusual', overview), null)
  assert.equal(cellNote({ repeats: 4, differs: ['Entry ID'] }), 'Same as row 4, but Entry ID differs')
  assert.equal(cellNote({ usual: 23950 }), 'Usually about ₹23,950')
  assert.equal(cellNote({ field: 'amount', texts: { amount: 'x' } }), 'Can’t be read')
  assert.equal(cellNote({ field: 'amount', texts: { amount: '' } }), 'Missing')
})
