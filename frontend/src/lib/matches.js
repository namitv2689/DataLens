/** What a ledger column can be matched to. */
export const FIELDS = [
  { id: 'date', name: 'Date', required: true },
  { id: 'account', name: 'Account', required: true },
  { id: 'amount', name: 'Amount', required: true },
  { id: 'segment', name: 'Segment' },
  { id: 'region', name: 'Region' },
]

const METRICS = [
  { name: 'Revenue, expenses and profit', needs: ['account', 'amount'] },
  { name: 'Margins', needs: ['account', 'amount'] },
  { name: 'Year-on-year growth', needs: ['date', 'account', 'amount'] },
  { name: 'Segment comparison', needs: ['segment', 'amount'] },
  { name: 'Region comparison', needs: ['region', 'amount'] },
]

const nameOf = (id) => FIELDS.find((field) => field.id === id).name.toLowerCase()

/** Which metrics the matched columns are enough for. `file` is null before an import. */
export function metricRows(file) {
  const rows = METRICS.map(({ name, needs }) => {
    const missing = needs.filter((id) => file?.matches?.[id] === undefined)
    return {
      name,
      needs: needs.map(nameOf).join(', '),
      status: missing.length ? `Needs ${missing.map(nameOf).join(', ')}` : 'Columns found',
    }
  })
  const capital = file?.columns.some(({ name }) => /invested.?capital/i.test(name))
  rows.push({
    name: 'Return on investment (ROI)',
    needs: 'invested capital',
    status: capital ? 'Columns found' : 'Needs invested capital',
  })
  if (file?.matches) return rows
  return rows.map((row) => ({ ...row, status: file ? 'Match columns first' : 'No file' }))
}
