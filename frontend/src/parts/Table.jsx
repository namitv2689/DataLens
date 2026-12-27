import { Value } from './Empty.jsx'

/**
 * columns: [{ name, number? }]. The first column names the row.
 * rows: [{ id, name, cells?, total? }]. A row without cells shows a dash in each column.
 * empty: the message to show when there are no rows.
 */
export function Table({ label, columns, rows, empty, minWidth }) {
  const cells = (row) =>
    columns.slice(1).map((column, i) => (
      <td key={column.name} className={column.number ? 'number' : ''}>
        <Value>{row.cells?.[i]}</Value>
      </td>
    ))
  return (
    <>
      <div className="scroll" role="region" aria-label={label} tabIndex={0}>
        <table style={{ minWidth }}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.name} scope="col" className={column.number ? 'number' : ''}>
                  {column.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.total ? 'total' : ''}>
                <th scope="row">{row.name}</th>
                {cells(row)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty-row">{empty}</p>}
    </>
  )
}
