import { useState } from 'react'
import { exactRupees, rupees } from '../../lib/format.js'
import { HYPOTHETICAL, dayName, livingRows, monthOf, profitRows } from '../../lib/student.js'
import { Button } from '../../parts/Button.jsx'
import { Screen } from '../../parts/Screen.jsx'
import { Rows } from '../../parts/student/StudentPanel.jsx'
import { useResult, useShared } from '../../state.js'

/** One month on a page, to keep or to show someone. It prints like the management report. */
export default function MonthReview() {
  const { view } = useShared().student
  const [month, setMonth] = useState(view.today.slice(0, 7))
  const { data: review, problem, loading } = useResult(`/student/review?month=${month}`)

  function print() {
    const title = document.title
    document.title = `DataLens month review ${monthOf(month)}`
    window.print()
    document.title = title
  }

  const on = view.settings.startup === true
  return (
    <Screen title="Month review" about={`One page to keep, or to show ${on ? 'a parent, a partner or a mentor' : 'a parent'}.`}>
      {problem && (
        <p role="alert" className="notice problem">
          {problem}
        </p>
      )}
      <div className="report">
        <article aria-busy={loading}>{review && <Page review={review} today={view.today} />}</article>
        <aside className="panel">
          <label htmlFor="review-month">Month</label>
          <select id="review-month" className="field" value={month} onChange={(event) => setMonth(event.target.value)}>
            {(review?.months ?? [month]).map((one) => (
              <option key={one} value={one}>
                {monthOf(one)}
              </option>
            ))}
          </select>
          <Button look="solid" disabled={!review} onClick={print}>
            Save as PDF
          </Button>
          <a className="button line" href={`/api/student/review/excel?month=${month}`} download>
            Download Excel
          </a>
          <p className="muted">For a PDF, your browser’s print window opens. Choose “Save as PDF” there.</p>
        </aside>
      </div>
    </Screen>
  )
}

function Page({ review, today }) {
  const { living, startup, spent, until } = review
  const month = monthOf(review.month).split(' ')[0]
  const largest = Object.entries(spent)[0]
  return (
    <>
      <p className="muted">Month review</p>
      <h2>{monthOf(review.month)}</h2>
      <p className="muted">{`Up to ${dayName(review.to)}. Amounts in Indian rupees.`}</p>
      <section>
        <h3>In short</h3>
        <ul className="observations">
          <li>
            {largest
              ? `You spent ${rupees(review.spent_total)} on yourself. ${largest[0]} was the largest part, at ${rupees(largest[1])}.`
              : `No expenses are written down for ${month}.`}
          </li>
          {startup && (
            <li>
              {startup.moved === 0
                ? 'No money moved between your two pockets.'
                : `You ${startup.moved < 0 ? 'took' : 'put'} ${rupees(Math.abs(startup.moved))} ${startup.moved < 0 ? 'out of' : 'into'} your startup.`}
              {` Its ${startup.profit < 0 ? 'loss' : 'profit'} for the month is ${rupees(Math.abs(startup.profit))}`}
              {startup.setup ? `, before setup costs of ${rupees(startup.setup)}.` : '.'}
            </li>
          )}
          {review.per_day !== null && (
            <li>
              {review.per_day >= 1
                ? `You can spend ${rupees(Math.floor(review.per_day))} a day until ${dayName(until.date, today)}.`
                : `Nothing is spare until ${dayName(until.date, today)}.`}
            </li>
          )}
        </ul>
        {review.per_day !== null && <p className="small-print">{HYPOTHETICAL}</p>}
      </section>
      <section>
        <h3>Living money</h3>
        {living ? (
          <Rows rows={livingRows(living, review.startup_on)} total={[review.current ? 'Left now' : 'Left at the end', living.left]} />
        ) : (
          <p className="muted">Not available. DataLens didn’t know how much money you had in this month.</p>
        )}
        {living && review.before_start && (
          <p className="muted">{`Expenses before ${dayName(living.opened)} are not in this list, because your money is counted from that day.`}</p>
        )}
      </section>
      {largest && (
        <section>
          <h3>Your own spending</h3>
          <Rows rows={Object.entries(spent)} total={['Total', review.spent_total]} />
        </section>
      )}
      {startup && (
        <section>
          <h3>Startup</h3>
          <Rows rows={profitRows(startup)} total={[startup.profit < 0 ? 'Loss' : 'Profit', startup.profit]} />
          <ul className="entry-list">
            <li>
              <span>Setup costs this month, not part of the profit</span>
              <b>{exactRupees(startup.setup)}</b>
            </li>
            <li>
              <span>Still to be paid by customers</span>
              <b>{exactRupees(startup.unpaid)}</b>
            </li>
            <li className="sum">
              <span>{review.current ? 'Startup cash now' : 'Startup cash at the end'}</span>
              <b>{exactRupees(startup.cash)}</b>
            </li>
          </ul>
        </section>
      )}
    </>
  )
}
