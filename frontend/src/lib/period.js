// A period is { start, months }. "start" counts months from January of year 0,
// so April 2026 is 2026 * 12 + 3. The financial year runs from April to March.

export const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']

const APRIL = 3

/** The financial year that a month belongs to, named by the year it begins in. */
export const yearOf = (month) => Math.floor((month - APRIL) / 12)

export const firstMonth = (year) => year * 12 + APRIL

export const wholeYear = (year) => ({ start: firstMonth(year), months: 12 })

export const currentYear = (today = new Date()) => yearOf(today.getFullYear() * 12 + today.getMonth())

export const yearName = (year) => `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`

export const monthName = (month) => `${MONTHS[(month - APRIL) % 12]} ${Math.floor(month / 12)}`

/** The whole year, its halves and its quarters. */
export function standardPeriods(year) {
  const start = firstMonth(year)
  const name = yearName(year)
  return [
    { name, start, months: 12 },
    ...[1, 2].map((half) => ({ name: `H${half} ${name}`, start: start + (half - 1) * 6, months: 6 })),
    ...[1, 2, 3, 4].map((quarter) => ({
      name: `Q${quarter} ${name}`,
      start: start + (quarter - 1) * 3,
      months: 3,
    })),
  ]
}

/** Every financial year between two months, the latest first. */
export function yearsBetween(first, last) {
  const years = []
  for (let year = yearOf(last); year >= yearOf(first); year--) years.push(year)
  return years
}

export const samePeriod = (a, b) => a.start === b.start && a.months === b.months

export function periodName(period) {
  const standard = standardPeriods(yearOf(period.start)).find((p) => samePeriod(p, period))
  if (standard) return standard.name
  const first = monthName(period.start)
  return period.months === 1 ? first : `${first} to ${monthName(period.start + period.months - 1)}`
}

export const yearBefore = (period) => ({ ...period, start: period.start - 12 })

/** The period that runs between two months, whichever was chosen first. */
export const between = (a, b) => ({ start: Math.min(a, b), months: Math.abs(a - b) + 1 })

/** Month names for a chart. The year is added when the period crosses more than one financial year. */
export function monthLabels(months) {
  const several = months.length > 0 && yearOf(months[0]) !== yearOf(months.at(-1))
  return months.map((month) => (several ? monthName(month).replace(' 20', ' ’') : monthName(month).slice(0, 3)))
}
