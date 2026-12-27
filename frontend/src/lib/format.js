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

/** 1250000 becomes 12.5, for charts and tables headed "₹ lakh" */
export const lakh = (value) => write(missing(value) ? value : value / 100000, 1)

/** 12.345 becomes 12.3% */
export const percent = (value) => write(value, 1, '', '%')
