import { dayName, explainStudent } from '../../lib/student.js'
import { exactRupees, shortDate } from '../../lib/format.js'
import { useShared } from '../../state.js'
import { Button } from '../Button.jsx'
import { Value } from '../Empty.jsx'
import { SidePanel } from '../SidePanel.jsx'

/** The side panel of the student area: what is behind one figure, or a customer's bill. */
export function StudentPanel({ figure, sale, onClose, ...extra }) {
  const { view } = useShared().student
  if (sale) return <CustomerBill sale={view.entries.sale?.find((one) => one.id === sale)} onClose={onClose} />
  const found = explainStudent(figure, view, extra)
  return (
    <SidePanel label="Explain this figure" title={found.name} about={figure} onClose={onClose}>
      <div className={`figure ${found.value < 0 ? 'loss' : ''}`}>
        <Value>{found.text === undefined ? exactRupees(found.value) : found.text}</Value>
      </div>
      <h3>Meaning</h3>
      <p>{found.meaning}</p>
      <h3>Calculation</h3>
      <Rows rows={found.rows} />
      {found.sum && <p className="sum-line">{found.sum}</p>}
    </SidePanel>
  )
}

export function Rows({ rows, total }) {
  return (
    <ul className="entry-list">
      {rows.map(([name, amount]) => (
        <li key={name}>
          <span>{name}</span>
          <b>{exactRupees(amount)}</b>
        </li>
      ))}
      {total && (
        <li className="sum">
          <span>{total[0]}</span>
          <b>
            <Value>{exactRupees(total[1])}</Value>
          </b>
        </li>
      )}
    </ul>
  )
}

function CustomerBill({ sale, onClose }) {
  const { settings } = useShared().student.view
  if (!sale) return null
  const number = `${sale.date.slice(0, 4)}-${String(sale.number).padStart(3, '0')}`

  function print() {
    const title = document.title
    document.title = `Bill ${number}`
    window.print()
    document.title = title
  }

  return (
    <SidePanel label="Customer bill" title={`Bill ${number}`} about={`bill ${sale.id}`} onClose={onClose} className="customer-bill">
      <p>
        <strong className={settings.startup_name ? '' : 'no-print'}>{settings.startup_name || 'Your startup’s name goes here'}</strong>
        {settings.startup_address && <span className="lines">{settings.startup_address}</span>}
      </p>
      {!settings.startup_name && (
        <Button to="/student/settings" className="no-print">
          Add the name and address
        </Button>
      )}
      <h3>{`To ${sale.customer}`}</h3>
      <p className="muted">{`Date: ${shortDate(sale.date)}`}</p>
      <Rows rows={[[`${sale.name_then}, ${sale.quantity} × ${exactRupees(sale.price)}`, sale.quantity * sale.price]]} total={['Total', sale.quantity * sale.price]} />
      <p className="sum-line">{sale.paid ? `Paid on ${dayName(sale.paid)} ${sale.paid.slice(0, 4)}` : `Please pay by ${dayName(sale.due)} ${sale.due.slice(0, 4)}`}</p>
      <p className="muted">GST is not charged on this bill.</p>
      <div className="no-print">
        <Button look="solid" onClick={print}>
          Print or save as PDF
        </Button>
        <p className="small-print">If you are registered for GST, use a tax invoice instead of this bill.</p>
      </div>
    </SidePanel>
  )
}
