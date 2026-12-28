import { count, exactRupees, shortDate } from './format.js'
import { FIELDS } from './matches.js'

/** The problems DataLens looks for. The ids match ACTIONS in backend/quality.py. */
export const PROBLEMS = [
  {
    id: 'missing',
    name: 'Missing values',
    why: 'A cell such as the region is empty, so the record can’t be placed.',
  },
  {
    id: 'unreadable',
    name: 'Values that can’t be read',
    why: 'An amount or date holds something else, such as “not known”.',
  },
  {
    id: 'duplicates',
    name: 'Duplicate records',
    why: 'Date, account, amount, segment and region all match an earlier record, so it may be counted twice.',
  },
  {
    id: 'date_formats',
    name: 'Dates in a second format',
    why: 'These dates are written differently from the usual format in the file.',
  },
  {
    id: 'unusual',
    name: 'Unusual amounts',
    why: 'More than five times the middle amount for the same account. They may still be correct.',
  },
]

const ACTIONS = {
  correct: { button: 'Correct', done: 'Corrected' },
  convert: { button: 'Convert to one format', done: 'Converted' },
  leave_out: { button: 'Leave out', done: 'Left out' },
  keep: { button: 'Keep', done: 'Kept' },
}

export function actionName(action, problem) {
  if (action === 'keep' && problem === 'missing') return 'Keep as missing'
  if (action === 'keep' && problem === 'unreadable') return 'Keep as missing'
  return ACTIONS[action].button
}

export const problemName = (id) => PROBLEMS.find((problem) => problem.id === id).name

export const fieldName = (id) => FIELDS.find((field) => field.id === id)?.name ?? 'Whole record'

const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`

/** "Left out 1 record", for the treatment register. */
export const fixSummary = ({ action, cells }) =>
  `${ACTIONS[action].done} ${action === 'leave_out' || action === 'keep' ? plural(cells, 'record', 'records') : plural(cells, 'value', 'values')}`

/** A field of a record as people read it: ₹12,50,000 or 27-12-2026, or the file's own text. */
export function showField(field, text, value) {
  if (field === 'amount' && typeof value === 'number') return exactRupees(value)
  if (field === 'date' && value) return shortDate(value)
  return text || null
}

/** A value from the register. Dates DataLens has saved are written 2026-12-27. */
export function showSaved(field, text) {
  if (field === 'date' && /^\d{4}-\d\d-\d\d$/.test(text)) return shortDate(text)
  if (field === 'amount' && /^-?\d+(\.\d+)?$/.test(text)) return exactRupees(Number(text))
  return text || 'Empty'
}

/** What is behind the count of one problem, or null when there is nothing to add. */
export function problemDetail(id, { missing, date_formats: formats }) {
  if (id === 'missing') {
    const columns = Object.entries(missing).filter(([, n]) => n > 0)
    return columns.length ? `Empty cells: ${columns.map(([field, n]) => `${fieldName(field)} ${count(n)}`).join(', ')}.` : null
  }
  if (id === 'date_formats' && Object.keys(formats).length > 1) {
    const used = Object.entries(formats).sort(([, a], [, b]) => b - a)
    const label = (name) => (name === 'YYYY-MM-DD' ? 'YYYY-MM-DD or an Excel date' : name)
    return `Formats in use: ${used.map(([name, n]) => `${label(name)} (${count(n)})`).join(', ')}.`
  }
  return null
}

/** Why a record is on the list, in a few words. */
export function cellNote(cell) {
  if (cell.repeats) {
    const differs = cell.differs.length ? `, but ${cell.differs.join(' and ')} differs` : ''
    return `Same as row ${count(cell.repeats)}${differs}`
  }
  if (cell.format) return `Written ${cell.format}`
  if (cell.usual !== undefined) return `Usually about ${exactRupees(cell.usual)}`
  return cell.texts[cell.field] ? 'Can’t be read' : 'Missing'
}
