// Every number on the site is written by one of these, so the format is the same everywhere.
// They return null when there is no figure, and the screen then says "No data yet".

const missing = (value) => typeof value !== 'number' || !Number.isFinite(value)

function write(value, decimals, before = '', after = '') {
  if (missing(value)) return null
  const digits = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const negative = value < 0 && /[1-9]/.test(digits)
  return `${negative ? '−' : ''}${before}${digits}${after}`
}

/** 1250000 becomes ₹12,50,000 */
export const rupees = (value) => write(value, 0, '₹')

/** For single records: 4500.5 becomes ₹4,500.50, and whole rupees stay ₹12,50,000 */
export const exactRupees = (value) => write(value, Number.isInteger(value) ? 0 : 2, '₹')

/** 190000 becomes 1,90,000 */
export const count = (value) => write(value, 0)

/** '2026-12-27' becomes 27-12-2026 */
export const shortDate = (iso) => iso.split('-').reverse().join('-')

/** 12.345 becomes 12.3% */
export const percent = (value) => write(value, 1, '', '%')

/** 12.345 becomes +12.3% */
export const signedPercent = (value) =>
  missing(value) ? null : `${value > 0 && write(value, 1) !== '0.0' ? '+' : ''}${percent(value)}`

/** The unit that keeps the numbers on a chart short, such as ₹ lakh. */
export function chartUnit(values) {
  const largest = Math.max(0, ...values.filter((value) => !missing(value)).map(Math.abs))
  if (largest >= 1e9) return { name: '₹ crore', size: 1e7 }
  if (largest >= 1e5) return { name: '₹ lakh', size: 1e5 }
  return { name: '₹', size: 1 }
}

/** 1250000 becomes 12.5 on a chart in ₹ lakh, and 4500 stays 4,500 on a chart in ₹. */
export const inUnit = (value, { size }) => write(missing(value) ? value : value / size, size === 1 ? 0 : 1)

/** The same number for an axis, without a needless ".0". */
export const onAxis = (value, { size }) => (value / size).toLocaleString('en-IN', { maximumFractionDigits: 2 }).replace('-', '−')

/** 0.912 becomes 0.91 */
export const twoDecimals = (value) => write(value, 2)

/** Records without a segment or region are grouped under an empty name. */
export const groupName = (name) => name || 'Not stated'
