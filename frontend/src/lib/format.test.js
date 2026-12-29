import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chartUnit, count, exactRupees, inUnit, percent, rupees, shortDate, signedPercent } from './format.js'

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

test('a chart uses the unit that keeps its numbers short', () => {
  const lakh = chartUnit([1250000, null, -40])
  assert.equal(lakh.name, '₹ lakh')
  assert.equal(inUnit(1250000, lakh), '12.5')
  assert.equal(chartUnit([4500]).name, '₹')
  assert.equal(inUnit(4500, chartUnit([4500])), '4,500')
  assert.equal(chartUnit([2e9]).name, '₹ crore')
  assert.equal(chartUnit([]).name, '₹')
})

test('percentages keep one decimal, and a rise carries a plus sign', () => {
  assert.equal(signedPercent(12.345), '+12.3%')
  assert.equal(signedPercent(-12.345), '−12.3%')
  assert.equal(signedPercent(0.01), '0.0%')
  assert.equal(percent(12.345), '12.3%')
})

test('a missing figure is never turned into a number', () => {
  for (const value of [undefined, null, NaN, Infinity, '']) {
    assert.equal(rupees(value), null)
    assert.equal(inUnit(value, chartUnit([])), null)
    assert.equal(signedPercent(value), null)
    assert.equal(percent(value), null)
  }
})

test('single records keep their paise, and dates are written day first', () => {
  assert.equal(exactRupees(1250000), '₹12,50,000')
  assert.equal(exactRupees(-4500.5), '−₹4,500.50')
  assert.equal(count(190000), '1,90,000')
  assert.equal(shortDate('2026-12-27'), '27-12-2026')
})
