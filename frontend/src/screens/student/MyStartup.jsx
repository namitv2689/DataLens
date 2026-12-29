import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { addEntry, finishEntry, moveMoney, saveStudentSettings } from '../../api.js'
import { exactRupees, rupees } from '../../lib/format.js'
import { RULES, dayName, monthOf, several } from '../../lib/student.js'
import { Button } from '../../parts/Button.jsx'
import { Panel, PanelGrid } from '../../parts/Panel.jsx'
import { Screen } from '../../parts/Screen.jsx'
import { AmountForm } from '../../parts/student/AmountForm.jsx'
import { Act, EntryList } from '../../parts/student/EntryList.jsx'
import { EntryForm } from '../../parts/student/EntryForm.jsx'
import { ExplainStudent } from '../../parts/student/ExplainStudent.jsx'
import { PriceTest } from '../../parts/student/PriceTest.jsx'
import { useShared } from '../../state.js'

const HIDDEN = 'My startup is hidden. You can turn it on in Student settings, at the bottom of the page.'

/** Every startup tool stays hidden until the student has answered the question. */
export default function MyStartup() {
  const { startup } = useShared().student.view.settings
  if (startup === null) return <Question />
  return startup ? <Tools /> : <Navigate to="/student/pockets" replace state={{ notice: HIDDEN }} />
}

function Question() {
  const { run, view } = useShared().student
  const navigate = useNavigate()
  const [problem, setProblem] = useState('')

  async function answer(startup) {
    try {
      await run(saveStudentSettings({ startup }))
      if (startup) navigate('/student/startup', { replace: true, state: { notice: 'My startup is on. Start by adding what you sell.' } })
    } catch (error) {
      setProblem(error.message)
    }
  }

  return (
    <Screen title="My startup" about="One question first.">
      <section className="panel question">
        <h2>Are you running a startup, or about to start one?</h2>
        <p className="muted">Selling things, tutoring as a business or building an app all count.</p>
        <div className="actions">
          <Button look="solid" onClick={() => answer(true)}>
            Yes, show the startup tools
          </Button>
          <Button onClick={() => answer(false)}>No, hide this section</Button>
        </div>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <p className="small-print">You can change this later in Student settings, at the bottom of the page.</p>
        {view.startup_saved && <p className="small-print">Your earlier startup entries are saved.</p>}
      </section>
    </Screen>
  )
}

function Tools() {
  const { startup, entries, settings, today } = useShared().student.view
  const products = entries.product.filter((one) => !one.done)
  const onSale = products.filter((one) => !one.idea)
  const day = (iso) => dayName(iso, today)
  const main = onSale[0]
  const { month } = startup
  const figures = [
    { name: 'Startup cash', value: rupees(startup.cash), below: 'What the startup can spend now', figure: 'cash', loss: startup.cash < 0 },
    { name: `Profit in ${monthOf(today).split(' ')[0]}`, value: rupees(month.profit), below: `So far, from ${several(month.sold, 'sale')}`, figure: 'profit', loss: month.profit < 0 },
    main && {
      name: `Left from each ${main.name}`,
      value: rupees(main.price - main.material - main.delivery),
      below: 'After making and sending it',
      figure: 'each',
      loss: main.price - main.material - main.delivery < 0,
      product: main,
    },
    {
      name: 'Lasts without sales',
      value: startup.lasts === null ? 'Not available' : startup.cash <= 0 ? 'No cash left' : several(startup.lasts.toFixed(1), 'month'),
      below: startup.lasts === null ? 'Add your monthly costs to see it' : 'At today’s monthly costs',
      figure: 'lasts',
    },
  ].filter(Boolean)
  const total = (list) => rupees(list.reduce((sum, one) => sum + one.amount, 0))

  return (
    <Screen
      title={settings.startup_name || 'My startup'}
      about={`${settings.startup_about ? `${settings.startup_about.replace(/\.$/, '')}. ` : ''}Kept apart from your living money.`}
    >
      <PanelGrid>
        <div className={`span-26 strip ${figures.length === 4 ? 'four' : 'three'}`}>
          {figures.map(({ name, value, below, figure, loss, ...extra }) => (
            <section key={figure} className="panel key-figure">
              <h3>{name}</h3>
              <p className={`figure ${loss ? 'loss' : ''} ${value === 'Not available' ? 'not-available' : ''}`}>{value}</p>
              <p className="muted">{below}</p>
              <ExplainStudent figure={figure} about={name} {...extra} />
            </section>
          ))}
        </div>

        <Panel title="Which product is worth your time?" note="What you sell, and ideas you are comparing.">
          <Products products={products} />
        </Panel>

        <PriceTest products={products} />
        <Sales onSale={onSale} day={day} />

        <Panel title="Setup costs" size={8} note="Paid once, to get started.">
          <EntryList
            kind="setup"
            entries={entries.setup}
            add="Add a setup cost"
            empty="Nothing yet, such as test materials or a logo."
            describe={(one) => ({ name: one.name, about: day(one.date), amount: exactRupees(one.amount) })}
            last={
              <li className="sum">
                <span>Total</span>
                <b>{total(entries.setup)}</b>
              </li>
            }
          />
        </Panel>
        <Panel title="Costs every month" size={8} note="Each one is taken from the startup’s cash on its day, every month.">
          <EntryList
            kind="cost"
            entries={entries.cost}
            add="Add a monthly cost"
            empty="Nothing yet, such as a stall or an online shop."
            describe={(one) => ({
              name: one.name,
              about: one.stopped ? `Stopped on ${day(one.stopped)}` : `Since ${day(one.date)}`,
              amount: exactRupees(one.amount),
            })}
            last={
              <li className="sum">
                <span>Each month now</span>
                <b>{rupees(startup.fixed)}</b>
              </li>
            }
          />
        </Panel>
        <PutIn day={day} />
        <Rules />
      </PanelGrid>
    </Screen>
  )
}

function Products({ products }) {
  const [editing, setEditing] = useState(null)
  const { startup } = useShared().student.view
  const close = () => setEditing(null)
  const edited = products.find((one) => one.id === editing)
  return (
    <>
      {products.length === 0 ? (
        <p className="muted form-note">Add what you sell to see what each one leaves you, and to record sales.</p>
      ) : (
        <div className="scroll" role="region" aria-label="Products" tabIndex={0}>
          <table style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">Product</th>
                {['Price', 'Left from each', 'For an hour of work', 'In stock'].map((name) => (
                  <th key={name} scope="col" className="number">
                    {name}
                  </th>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>
              {products.map((one) => {
                const each = one.price - one.material - one.delivery
                return (
                  <tr key={one.id}>
                    <th scope="row">
                      {one.name}
                      <span className="muted block">
                        {[one.idea && 'An idea', one.minutes && `${several(one.minutes, 'minute')} to make`].filter(Boolean).join(', ')}
                      </span>
                    </th>
                    <td className="number">{exactRupees(one.price)}</td>
                    <td className={`number ${each < 0 ? 'loss' : ''}`}>{exactRupees(each)}</td>
                    <td className="number">{one.minutes ? rupees((each * 60) / one.minutes) : <span className="muted">Add the minutes</span>}</td>
                    <td className="number">{one.idea ? '' : one.stocked ? startup.stock[one.id] : 'Made to order'}</td>
                    <td className="number">
                      <Button aria-label={`Edit ${one.name}`} onClick={() => setEditing(one.id)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing !== null ? (
        <EntryForm key={editing} kind="product" entry={edited} onClose={close} />
      ) : (
        <Button className="add-entry" look={products.length ? 'line' : 'solid'} onClick={() => setEditing('new')}>
          Add a product
        </Button>
      )}
    </>
  )
}

function Sales({ onSale, day }) {
  const { view } = useShared().student
  const { openStudent } = useShared()
  const { entries, startup, today } = view
  const [id, setId] = useState(null)
  const [form, setForm] = useState(null) // "paid", "later" or "made"
  const product = onSale.find((one) => one.id === id) ?? onSale[0]
  const unpaid = entries.sale.filter((one) => !one.paid)
  const others = entries.sale.filter((one) => one.paid).toReversed()
  const stock = product?.stocked ? startup.stock[product.id] : null
  const names = Object.fromEntries(entries.product.map((one) => [one.id, one.name]))
  const about = (one) => `${one.quantity} × ${one.name_then}`

  return (
    <Panel title="Sales and stock" size={16}>
      {!product ? (
        <p className="muted form-note">Add a product that is on sale to record what you make and sell.</p>
      ) : (
        <>
          {onSale.length > 1 && (
            <select className="field" aria-label="Product" value={product.id} onChange={(event) => setId(Number(event.target.value))}>
              {onSale.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          )}
          <p className="muted">
            {stock === null ? `${product.name}, made to order, ${exactRupees(product.price)} each.` : `${stock} × ${product.name} in stock, ${exactRupees(product.price)} each.`}
          </p>
          {form ? (
            <EntryForm
              key={form}
              kind={form === 'made' ? 'batch' : 'sale'}
              entry={{ product: product.id, ...(form === 'made' ? {} : { quantity: 1, isPaid: form === 'paid' }) }}
              onClose={() => setForm(null)}
            />
          ) : (
            <div className="actions">
              <Act
                key={product.id}
                look="solid"
                name="Sold one, paid now"
                disabled={stock === 0}
                run={() => addEntry('sale', { product: product.id, quantity: 1, date: today, paid: today })}
              />
              <Button disabled={stock === 0} onClick={() => setForm('later')}>
                Sold, pays later
              </Button>
              <Button disabled={stock === 0} onClick={() => setForm('paid')}>
                Sold several
              </Button>
              {stock !== null && <Button onClick={() => setForm('made')}>I made more</Button>}
            </div>
          )}
          {stock === 0 && !form && <p className="muted form-note">Nothing is in stock. Record what you made first.</p>}
        </>
      )}
      <h3 className="sub-list">Customers who still have to pay</h3>
      <EntryList
        kind="sale"
        entries={unpaid}
        empty={entries.sale.length ? 'Everyone has paid.' : 'No sales yet.'}
        describe={(one) => ({
          name: one.customer,
          about: (
            <>
              {`${about(one)}, `}
              {one.due < today ? <span className="loss">{`late since ${day(one.due)}`}</span> : `due ${day(one.due)}`}
              <button type="button" className="line-name" onClick={() => openStudent({ sale: one.id })} aria-label={`See the bill for ${one.customer}`}>
                See the bill
              </button>
            </>
          ),
          amount: exactRupees(one.quantity * one.price),
          action: { name: 'Paid', run: () => finishEntry('sale', one.id) },
        })}
      />
      {others.length > 0 && (
        <details className="more">
          <summary>{`Paid sales (${others.length})`}</summary>
          <EntryList
            kind="sale"
            entries={others}
            describe={(one) => ({
              name: about(one),
              about: (
                <>
                  {day(one.date)}
                  {one.customer && `, ${one.customer}`}
                  {one.number && (
                    <button type="button" className="line-name" onClick={() => openStudent({ sale: one.id })} aria-label={`See the bill for ${one.customer}`}>
                      See the bill
                    </button>
                  )}
                </>
              ),
              amount: exactRupees(one.quantity * one.price),
            })}
          />
        </details>
      )}
      {entries.batch.length > 0 && (
        <details className="more">
          <summary>{`Stock you made (${entries.batch.length})`}</summary>
          <EntryList
            kind="batch"
            entries={entries.batch.toReversed()}
            describe={(one) => ({
              name: `${one.quantity} × ${names[one.product]}`,
              about: `${day(one.date)}, ${exactRupees(one.material)} each`,
              amount: exactRupees(one.quantity * one.material),
            })}
          />
        </details>
      )}
    </Panel>
  )
}

function PutIn({ day }) {
  const { view } = useShared().student
  const { entries, startup, living } = view
  const total = startup.mine + startup.table.others
  const share = (amount) => (total > 0 ? `${Math.round((100 * amount) / total)}% of the money` : '')
  const moved = entries.move.reduce((sum, one) => sum + one.amount, 0)
  return (
    <Panel title="Who put money in" size={10} className="wide">
      <EntryList
        kind="contribution"
        entries={entries.contribution}
        add="Add money put in"
        empty={moved ? null : 'Nobody yet. Money you move on Two pockets shows here too.'}
        describe={(one) => ({ name: one.mine ? `${one.name} (you)` : one.name, about: `${day(one.date)}. ${share(one.amount)}`, amount: exactRupees(one.amount) })}
      />
      {(moved !== 0 || total > 0) && (
        <ul className="entry-list">
          {moved !== 0 && (
            <li>
              <span>
                Moved from your living money<small>After what you took back</small>
              </span>
              <b>{exactRupees(moved)}</b>
            </li>
          )}
          <li className="sum">
            <span>
              Yours in all<small>{share(startup.mine)}</small>
            </span>
            <b>{exactRupees(startup.mine)}</b>
          </li>
        </ul>
      )}
      {startup.mine > 0 && living && (
        <AmountForm label="Take money back to your living money (₹)" button="Take back" look="line" done="It is back in your living money." send={(amount) => moveMoney(-amount, 0)}>
          <span className="muted hint">One month of costs has to stay in the startup.</span>
        </AmountForm>
      )}
    </Panel>
  )
}

function Rules() {
  const { view, run } = useShared().student
  const { steps } = view.settings
  const toggle = (id) => run(saveStudentSettings({ steps: steps.includes(id) ? steps.filter((one) => one !== id) : [...steps, id] })).catch(() => {})
  return (
    <Panel title="Rules and funding" note="General information, not advice. Rules change, so check the official site before you apply.">
      <ul className="entry-list">
        {RULES.map(({ id, name, about, link }) => (
          <li key={id}>
            <label className="tick">
              <input type="checkbox" checked={steps.includes(id)} onChange={() => toggle(id)} />
              <span>
                {name}
                <small>{about}</small>
              </span>
            </label>
            <a className="link" href={link} target="_blank" rel="noreferrer" aria-label={`Read more: ${name}`}>
              Read more
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
