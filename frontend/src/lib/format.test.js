import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lakh, percent, rupees } from './format.js'

test('rupees use Indian grouping', () => {
  assert.equal(rupees(1250000), '₹12,50,000')
  assert.equal(rupees(999), '₹999')
  assert.equal(rupees(123456789), '₹12,34,56,789')
})

test('negative amounts carry a minus sign, and zero never does', () => {
  assert.equal(rupees(-1250000), '−₹12,50,000')
  assert.equal(rupees(-0.2), '₹0')
  assert.equal(percent(-0.01), '0.0%')
})

test('lakh and percent keep one decimal', () => {
  assert.equal(lakh(1250000), '12.5')
  assert.equal(percent(12.345), '12.3%')
})

test('a missing figure is never turned into a number', () => {
  for (const value of [undefined, null, NaN, Infinity, '']) {
    assert.equal(rupees(value), null)
    assert.equal(lakh(value), null)
    assert.equal(percent(value), null)
  }
})
