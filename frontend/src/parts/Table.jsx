import { useState } from 'react'
import { Value } from './Empty.jsx'

/**
 * columns: [{ name, number? }]. The first column names the row.
 * rows: [{ id, name, cells?, total?, sort? }]. A row without cells shows a dash in each column.
 * With `sortable`, `sort` holds the plain values behind the row, one for each column. A total stays last.
 * empty: the message to show when there are no rows.
 */
export function Table({ label, columns, rows, empty, minWidth, sortable }) {
  const [sort, setSort] = useState(null)
  const shown = sort && sortable ? sorted(rows, sort) : rows
  return (
    <>
      <div className="scroll" role="region" aria-label={label} tabIndex={0}>
        <table style={{ minWidth }}>
          <thead>
            <tr>
              {columns.map((column, i) => (
                <th
                  key={column.name}
                  scope="col"
                  className={column.number ? 'number' : ''}
                  aria-sort={sort?.by === i ? (sort.descending ? 'descending' : 'ascending') : undefined}
                >
                  {sortable ? (
                    <button
                      type="button"
                      className="sort"
                      onClick={() => setSort({ by: i, descending: sort?.by === i ? !sort.descending : Boolean(column.number) })}
                    >
                      {column.name}
                      <span aria-hidden="true">{sort?.by === i ? (sort.descending ? ' ↓' : ' ↑') : ''}</span>
                    </button>
                  ) : (
                    column.name
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} className={row.total ? 'total' : ''}>
                <th scope="row">{row.name}</th>
                {columns.slice(1).map((column, i) => (
                  <td key={column.name} className={column.number ? 'number' : ''}>
                    <Value>{row.cells?.[i]}</Value>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty-row">{empty}</p>}
    </>
  )
}

/** Missing values and the total stay at the end, whichever way the rest is sorted. */
function sorted(rows, { by, descending }) {
  const last = (row) => (row.total ? 2 : row.sort[by] === null || row.sort[by] === undefined ? 1 : 0)
  return [...rows].sort((a, b) => {
    if (last(a) || last(b)) return last(a) - last(b)
    const [one, other] = [a.sort[by], b.sort[by]]
    const order = typeof one === 'number' ? one - other : String(one).localeCompare(String(other))
    return descending ? -order : order
  })
}
