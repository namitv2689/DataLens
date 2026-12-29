import { useState } from 'react'
import { addEntry, finishEntry, saveEntry, saveStudentSettings } from '../../api.js'
import { exactRupees, rupees } from '../../lib/format.js'
import { dayName, listed, monthOf, several } from '../../lib/student.js'
import { Panel, PanelGrid } from '../../parts/Panel.jsx'
import { Screen } from '../../parts/Screen.jsx'
import { AmountForm } from '../../parts/student/AmountForm.jsx'
import { EntryList } from '../../parts/student/EntryList.jsx'
import { ExplainStudent } from '../../parts/student/ExplainStudent.jsx'
import { Limits } from '../../parts/student/Limits.jsx'
import { QuickExpense } from '../../parts/student/QuickExpense.jsx'
import { StartMoney } from '../../parts/student/StartMoney.jsx'
import { StatementUpload } from '../../parts/student/StatementUpload.jsx'
import { useShared } from '../../state.js'

const OFTEN = { once: '', month: ', every month', year: ', every year' }
const FEES = {
  fee: (date) => (date ? `Due ${date}` : 'Fee'),
  scholarship: (date) => `${date ? `Expected ${date}. ` : ''}Add it under Money coming in when it arrives`,
  deposit: (date) => (date ? `Comes back ${date}` : 'Comes back when you leave'),
  loan: (date) => (date ? `Loan taken ${date}` : 'Loan'),
}

export default function MonthlyMoney() {
  const { view } = useShared().student
  const { living, until, today, entries, small, friends, settings } = view
  const day = (iso) => dayName(iso, today)
  const month = today.slice(0, 7)
  const late = (iso) => (iso < today ? <span className="loss">{`Late since ${day(iso)}`}</span> : null)
  const thisMonth = (kind) => entries[kind].filter((one) => one.date.startsWith(month)).toReversed()
  const until_ = day(until.date)
  const people = entries.friend.filter((one) => !one.done)

  return (
    <Screen title="Monthly money" about={`${monthOf(today)} so far: what came in, where it went, and what is safe to spend today.`}>
      <PanelGrid>
        {living ? (
          <Panel title="Safe to spend each day" size={10}>
            <p className={`figure ${living.per_day < 0 ? 'loss' : ''}`}>{rupees(Math.floor(living.per_day))}</p>
            <p className="muted">
              {living.free < 0
                ? `Bills and money kept aside are more than you have. Nothing is spare until ${until_}.`
                : `For the ${several(until.days, 'day')} until ${until_}, after bills, money you owe and money kept aside.`}
              {!until.name && ' List your next certain money below to count to that day instead.'}
            </p>
            <ExplainStudent figure="day" about="what is safe to spend each day" />
          </Panel>
        ) : (
          <StartMoney />
        )}
        <Panel
          title="Add an expense"
          size={living ? 16 : 26}
          note="Type it as you would say it, such as “chai 20”. DataLens suggests the category."
        >
          <QuickExpense />
          <StatementUpload />
        </Panel>

        <Panel title="Where it went" size={16} note={`Your share only, in ${monthOf(today)}.`}>
          <Limits />
          {small.count > 1 && (
            <div className="verdict">
              <b>{`${several(small.count, 'small payment')} came to ${rupees(small.total)}`}</b>
              Each was under ₹200, so they are easy to miss.
            </div>
          )}
        </Panel>
        <Panel title="Money coming in" size={10} note="Money that hasn’t arrived is never counted. Money you are certain of sets the day everything has to last until.">
          <EntryList
            kind="expected"
            entries={entries.expected}
            add="Add expected money"
            empty="Nothing expected yet, such as pocket money or a stipend."
            describe={(one) => ({
              name: one.name,
              about: (
                <>
                  {late(one.date) ?? `Expected ${day(one.date)}`}
                  {OFTEN[one.every]}
                  {!one.certain && ', not certain'}
                </>
              ),
              amount: exactRupees(one.amount),
              action: { name: 'It arrived', run: () => finishEntry('expected', one.id) },
            })}
          />
          <h3 className="sub-list">{`Arrived in ${monthOf(today)}`}</h3>
          <EntryList
            kind="income"
            entries={thisMonth('income')}
            add="Add money that arrived"
            empty="Nothing has arrived yet this month."
            describe={(one) => ({ name: one.name, about: day(one.date), amount: exactRupees(one.amount) })}
          />
        </Panel>

        <Panel title="Bills" size={8} note={`The ones before ${until_} are taken off what you can spend.`}>
          <EntryList
            kind="bill"
            entries={entries.bill}
            add="Add a bill"
            empty="No bills yet, such as rent or an exam form."
            describe={(one) => ({
              name: one.name,
              about: (
                <>
                  {late(one.date) ?? `Due ${day(one.date)}`}
                  {OFTEN[one.every]}
                </>
              ),
              amount: exactRupees(one.amount),
              action: { name: 'I paid', run: () => finishEntry('bill', one.id) },
            })}
          />
        </Panel>
        <Panel title="Subscriptions" size={8} note="What each one costs in a year. Test stopping one.">
          <EntryList
            kind="subscription"
            entries={entries.subscription}
            add="Add a subscription"
            empty="No subscriptions yet."
            describe={(one) => ({
              name: one.name,
              about: one.active ? (
                <>
                  {`${exactRupees(one.amount)} a ${one.every}. `}
                  {late(one.date) ?? `Next ${day(one.date)}`}
                </>
              ) : (
                'Stopped, so it isn’t counted'
              ),
              amount: `${exactRupees(one.every === 'month' ? one.amount * 12 : one.amount)} a year`,
              action: one.active
                ? one.date <= today
                  ? { name: 'I paid', run: () => finishEntry('subscription', one.id) }
                  : { name: 'Stop', run: () => saveEntry('subscription', one.id, { active: false }) }
                : { name: 'Keep', run: () => saveEntry('subscription', one.id, { active: true }) },
            })}
          />
        </Panel>
        <Panel title="Money owed" size={10} className="wide" note="What friends owe you isn’t counted until it’s paid. What you owe is kept aside.">
          <EntryList
            kind="friend"
            entries={people}
            add="Add a friend"
            empty="Add a friend to split a cost with them."
            describe={(one) => {
              const owed = friends[one.id]
              return {
                name: one.name,
                about: owed > 0 ? 'Owes you' : owed < 0 ? 'Paid you too much' : 'All settled',
                amount: exactRupees(Math.abs(owed)),
                action:
                  owed > 0 ? { name: 'Paid back', run: () => addEntry('payback', { friend: one.id, amount: owed, date: today }) } : undefined,
              }
            }}
          />
          <h3 className="sub-list">You owe</h3>
          <EntryList
            kind="debt"
            entries={entries.debt}
            add="Add money you owe"
            empty="Nothing. Pay-later apps count here too."
            describe={(one) => ({
              name: one.name,
              about: (
                <>
                  {one.note && `${one.note}. `}
                  {late(one.date) ?? `Pay back by ${day(one.date)}`}
                </>
              ),
              amount: exactRupees(one.amount),
              action: { name: 'I paid', run: () => finishEntry('debt', one.id) },
            })}
          />
          {(entries.payback.length > 0 || entries.repayment.length > 0) && (
            <Settled entries={entries} day={day} />
          )}
        </Panel>

        <Panel title="Term costs and emergency money" size={10} note="Big costs that don’t come every month. What you have saved is kept aside, and the full cost once it is due before your next money.">
          <EntryList
            kind="term"
            entries={entries.term}
            add="Add a term cost"
            empty="Nothing yet, such as books or the trip home."
            describe={(one) => ({
              name: one.name,
              about: `Needed by ${day(one.date)}, ${exactRupees(one.amount - one.saved)} still to save`,
              amount: `${exactRupees(one.saved)} of ${exactRupees(one.amount)}`,
              action: { name: 'I paid', run: () => finishEntry('term', one.id) },
            })}
          />
          <AmountForm
            key={settings.emergency}
            label="Emergency money, for days that go wrong (₹)"
            button="Keep aside"
            look="line"
            value={settings.emergency}
            send={(emergency) => saveStudentSettings({ emergency })}
          />
        </Panel>
        <Panel title="Fees, scholarship and loan" size={16} note="Large amounts to remember. None of them is counted as money you can spend.">
          <EntryList
            kind="fee"
            entries={entries.fee}
            add="Add a fee, scholarship, deposit or loan"
            empty="Nothing yet."
            describe={(one) => ({
              name: one.name,
              about: [
                one.type === 'loan' && one.rate
                  ? `At ${one.rate}% a year, about ${rupees((one.amount * one.rate) / 1200)} of interest builds up each month while you study`
                  : FEES[one.type](one.date && day(one.date)),
                one.note,
              ]
                .filter(Boolean)
                .join('. '),
              amount: exactRupees(one.amount),
            })}
          />
        </Panel>

        <Expenses day={day} />
      </PanelGrid>
    </Screen>
  )
}

/** Every payment between friends that is over, so that a mistake can be put right. */
function Settled({ entries, day }) {
  const names = Object.fromEntries(entries.friend.map((one) => [one.id, one.name]))
  return (
    <details className="more">
      <summary>Already settled</summary>
      <EntryList
        kind="payback"
        entries={entries.payback.toReversed()}
        describe={(one) => ({ name: `${names[one.friend]} paid you`, about: day(one.date), amount: exactRupees(one.amount) })}
      />
      <EntryList
        kind="repayment"
        entries={entries.repayment.toReversed()}
        describe={(one) => ({ name: `You paid ${one.name}`, about: day(one.date), amount: exactRupees(one.amount) })}
      />
    </details>
  )
}

function Expenses({ day }) {
  const { view } = useShared().student
  const { today, entries } = view
  const names = Object.fromEntries(entries.friend.map((one) => [one.id, one.name]))
  const months = [...new Set([today.slice(0, 7), ...entries.expense.map((one) => one.date.slice(0, 7))])].sort().reverse()
  const [month, setMonth] = useState(months[0])
  const shown = entries.expense
    .filter((one) => one.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  return (
    <Panel
      title="Expenses"
      action={
        <select className="field month-choice" aria-label="Month" value={month} onChange={(event) => setMonth(event.target.value)}>
          {months.map((one) => (
            <option key={one} value={one}>
              {monthOf(one)}
            </option>
          ))}
        </select>
      }
    >
      <EntryList
        kind="expense"
        entries={shown}
        add="Add an expense with a date"
        empty="Nothing written down for this month."
        describe={(one) => ({
          name: one.name,
          about: `${day(one.date)}, ${one.category}${one.shared_with.length ? `, split with ${listed(one.shared_with.map((id) => names[id]))}` : ''}`,
          amount: exactRupees(one.amount),
        })}
      />
    </Panel>
  )
}
