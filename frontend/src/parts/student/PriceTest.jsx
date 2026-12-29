import { useState } from 'react'
import { saveStudentSettings } from '../../api.js'
import { rupees } from '../../lib/format.js'
import { HYPOTHETICAL, testPrice } from '../../lib/student.js'
import { useShared } from '../../state.js'
import { Panel } from '../Panel.jsx'
import { AmountForm } from './AmountForm.jsx'

/** Tries another price, material cost or working time for one product. Nothing here is saved. */
export function PriceTest({ products }) {
  const [id, setId] = useState(null)
  const product = products.find((one) => one.id === id) ?? products[0]
  return (
    <Panel title="Test a price" size={10} note="Find how many sales pay for the month. Nothing here changes your product.">
      {product ? (
        <>
          {products.length > 1 && (
            <select className="field" aria-label="Product to test" value={product.id} onChange={(event) => setId(Number(event.target.value))}>
              {products.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          )}
          <Test key={[product.id, product.price, product.material, product.minutes, product.delivery].join()} product={product} />
        </>
      ) : (
        <p className="muted form-note">Add a product first.</p>
      )}
    </Panel>
  )
}

function Test({ product }) {
  const { settings, startup } = useShared().student.view
  const { wage } = settings
  const [tried, setTried] = useState({ price: product.price, material: product.material, minutes: product.minutes })
  const { fixed } = startup
  const found = testPrice({ ...tried, delivery: product.delivery, wage, fixed })
  const step = tried.price >= 1000 ? 50 : tried.price >= 100 ? 10 : 1
  const rows = [
    ['price', 'Price of one', step, rupees],
    ['material', 'Materials for one', step, rupees],
    ...(tried.minutes ? [['minutes', 'Minutes to make one', 5, String]] : []),
  ]
  const sent = product.delivery ? 'making and sending it' : 'making it'
  return (
    <>
      <div className="steppers">
        {rows.map(([key, name, by, write]) => (
          <div key={key}>
            <span>{name}</span>
            <div>
              <button type="button" aria-label={`Lower: ${name}`} disabled={tried[key] <= (key === 'material' ? 0 : by)} onClick={() => setTried({ ...tried, [key]: Math.max(key === 'material' ? 0 : 1, tried[key] - by) })}>
                −
              </button>
              <b>{write(tried[key])}</b>
              <button type="button" aria-label={`Raise: ${name}`} onClick={() => setTried({ ...tried, [key]: tried[key] + by })}>
                +
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="verdict" role="status">
        {found.each <= 0 ? (
          <>
            <b className="loss">This price loses money on every sale</b>
            {`Materials and sending cost ${rupees(tried.material + product.delivery)}${tried.minutes ? ', before your time' : ''}.`}
          </>
        ) : (
          <>
            <b>{fixed ? `Sell ${found.toCover} a month to cover your costs` : 'You have no monthly costs to cover'}</b>
            {`Each one leaves ${rupees(found.each)} after ${sent}. `}
            {found.afterTime !== null &&
              (found.afterTime >= 0
                ? `Paying yourself ${rupees(wage)} an hour, each one leaves ${rupees(found.afterTime)}.`
                : `That is less than ${rupees(wage)} an hour for your time.`)}
          </>
        )}
      </div>
      {tried.minutes ? (
        <AmountForm key={wage} label="What an hour of your time is worth (₹)" button="Use" look="line" value={wage} send={(amount) => saveStudentSettings({ wage: amount })} />
      ) : (
        <p className="muted">{`To count your own time, edit the product and enter the minutes to make one.`}</p>
      )}
      <p className="small-print">{HYPOTHETICAL}</p>
    </>
  )
}
