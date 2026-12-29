import { useEffect, useState } from 'react'
import { moveMoney, removeEntry, saveStudentSettings } from '../../api.js'
import { rupees } from '../../lib/format.js'
import { canMove, dayByDay, dayName, keptAside, several, startingNeed } from '../../lib/student.js'
import { Button } from '../../parts/Button.jsx'
import { Panel, PanelGrid } from '../../parts/Panel.jsx'
import { Screen } from '../../parts/Screen.jsx'
import { DayBars } from '../../parts/student/DayBars.jsx'
import { Act } from '../../parts/student/EntryList.jsx'
import { ExplainStudent } from '../../parts/student/ExplainStudent.jsx'
import { StartMoney } from '../../parts/student/StartMoney.jsx'
import { useShared } from '../../state.js'

/** The first screen of the student area. The second pocket is there only for a student with a startup. */
export default function Pockets() {
  const { view, run } = useShared().student
  const { living, startup, until, today } = view
  // Until the slider is moved, the daily amount follows the saved one, or what the money allows.
  const [chosen, setChosen] = useState(null)
  const need = chosen ?? startingNeed(view)
  const [wanted, setWanted] = useState(0)

  // The daily amount is remembered a moment after the slider stops.
  const saved = view.settings.need
  useEffect(() => {
    if (chosen === null || chosen === saved) return
    const timer = setTimeout(() => run(saveStudentSettings({ need: chosen })).catch(() => {}), 500)
    return () => clearTimeout(timer)
  }, [chosen, saved, run])

  const about = startup
    ? 'Your living money and your startup money stay apart. Test moving money between them here first, and see what it does to both.'
    : 'See how long your money lasts, and what each day can cost.'
  const title = startup ? 'Two pockets' : 'Day by day'
  if (!living) {
    return (
      <Screen title={title} about={about}>
        <PanelGrid>
          <StartMoney />
          {startup && <StartupPocket startup={startup} move={0} />}
        </PanelGrid>
      </Screen>
    )
  }

  const most = Math.max(100, Math.floor(Math.max(0, living.free) / 50) * 50)
  const move = startup ? Math.min(wanted, most) : 0
  const short = dayByDay(view, need, move).find((day) => day.left < keptAside(view))
  const safe = canMove(living.free, need, until.days)
  const perDay = Math.floor((living.free - move) / until.days)
  const day = dayName(until.date, today)
  const daily = (
    <>
      <div className="slider">
        <label htmlFor="need">I need each day</label>
        <b>{rupees(need)}</b>
      </div>
      <input
        type="range"
        id="need"
        min={0}
        max={Math.max(400, Math.ceil((living.per_day * 2) / 50) * 50, need)}
        step={10}
        value={need}
        onChange={(event) => setChosen(Number(event.target.value))}
      />
    </>
  )

  return (
    <Screen title={title} about={about}>
      <PanelGrid>
        <Panel title="Living money" size={startup ? 8 : 10}>
          <Now value={living.left - move} was={move ? living.left : null} />
          <p className="muted">{`${rupees(Math.max(0, perDay))} a day until ${day}`}</p>
          <ul className="entry-list spread">
            {[
              ['Bills still to come', living.bills],
              ['Money you owe', living.debts],
              ['Kept for term costs', living.term],
              ['Emergency money', living.emergency],
            ].map(([name, amount]) => (
              <li key={name}>
                <span>{name}</span>
                <b>{rupees(amount)}</b>
              </li>
            ))}
            <li className="sum">
              <span>Free to use</span>
              <b className={living.free - move < 0 ? 'loss' : ''}>{rupees(living.free - move)}</b>
            </li>
          </ul>
          <ExplainStudent figure="left" about="living money" />
        </Panel>

        {startup ? (
          <Panel title="Can my startup have some?" size={10} note="The most you can move and still live on your daily amount">
            <p className="figure">{rupees(safe)}</p>
            {daily}
            <div className="slider">
              <label htmlFor="move">Move to my startup</label>
              <b>{rupees(move)}</b>
            </div>
            <input type="range" id="move" min={0} max={most} step={50} value={move} onChange={(event) => setWanted(Number(event.target.value))} />
            <MoveAnswer view={view} move={move} safe={safe} short={short} />
            <MoveButtons view={view} move={move} need={need} short={short} onMoved={() => setWanted(0)} />
            <ExplainStudent figure="safe" about="the most you can move" need={need} />
          </Panel>
        ) : (
          <Panel title="Will it last?" size={16} note="Try a daily amount and watch the days below.">
            {daily}
            <div className="verdict" role="status">
              {short ? (
                <>
                  <b className="loss">{`You run short on ${dayName(short.date, today)}.`}</b>
                  {living.per_day >= 1 ? `Spend ${rupees(perDay)} a day or less to reach ${day}.` : `Nothing is spare until ${day}.`}
                </>
              ) : (
                <>
                  <b className="gain">Yes, it lasts.</b>
                  {`You would have ${rupees(safe)} spare on ${day}.`}
                </>
              )}
            </div>
            <ExplainStudent figure="day" about="what is safe to spend each day" />
          </Panel>
        )}
        {startup && <StartupPocket startup={startup} move={move} />}
        <DayBars view={view} need={need} move={move} linked={Boolean(startup)} />
      </PanelGrid>
    </Screen>
  )
}

function Now({ value, was }) {
  return (
    <p className={`figure ${value < 0 ? 'loss' : ''}`}>
      {rupees(value)}
      {was !== null && <span className="was">{`was ${rupees(was)}`}</span>}
    </p>
  )
}

function StartupPocket({ startup, move }) {
  const cash = startup.cash + move
  const stock = Object.values(startup.stock)
  return (
    <Panel title="Startup money" size={8}>
      <Now value={cash} was={move ? startup.cash : null} />
      <p className="muted">
        {startup.fixed ? `Lasts ${several((Math.max(0, cash) / startup.fixed).toFixed(1), 'month')} without a sale` : 'No monthly costs yet'}
      </p>
      <ul className="entry-list spread">
        {[
          ['Costs every month', rupees(startup.fixed)],
          ...(stock.length ? [['Things in stock', stock.reduce((total, one) => total + one, 0)]] : []),
          ['Customers owe you', rupees(startup.unpaid)],
          ['You have put in', rupees(startup.mine + move)],
        ].map(([name, value], i, all) => (
          <li key={name} className={i === all.length - 1 ? 'sum' : ''}>
            <span>{name}</span>
            <b>{value}</b>
          </li>
        ))}
      </ul>
      <ExplainStudent figure="cash" about="startup cash" />
    </Panel>
  )
}

function MoveAnswer({ view, move, safe, short }) {
  const product = view.entries.product.find((one) => !one.done && !one.idea && one.material > 0)
  let answer
  if (short) {
    answer = [
      <b key="b" className="loss">{`${move ? 'Too much. ' : ''}You run short on ${dayName(short.date, view.today)}.`}</b>,
      safe ? `Move ${rupees(safe)} or less, or live on less each day.` : 'Nothing is spare at this daily amount.',
    ]
  } else if (!move) {
    answer = [<b key="b">Nothing moved</b>, 'Drag the second slider to test an amount.']
  } else {
    const make = product && Math.floor(move / product.material)
    const back = product && product.price > product.delivery ? Math.ceil(move / (product.price - product.delivery)) : null
    answer = [
      <b key="b" className="gain">
        You can do this.
      </b>,
      !product
        ? 'Your living money still lasts.'
        : make === 0
          ? `It is less than the ${rupees(product.material)} that one ${product.name} costs to make.`
          : `It pays for making ${make} × ${product.name}. ${back && back <= make ? `Selling ${back} of them brings the ${rupees(move)} back.` : 'Selling them all would not bring it all back.'}`,
    ]
  }
  return (
    <div className="verdict" role="status">
      {answer}
    </div>
  )
}

function MoveButtons({ view, move, need, short, onMoved }) {
  const { run } = useShared().student
  const [problem, setProblem] = useState('')
  const last = view.entries.move.at(-1)

  async function send() {
    setProblem('')
    try {
      await run(moveMoney(move, need))
      onMoved()
    } catch (error) {
      setProblem(error.message)
    }
  }
  return (
    <div className="actions">
      <Button look="solid" disabled={!move || Boolean(short)} onClick={send}>
        {move ? `Move ${rupees(move)}` : 'Move'}
      </Button>
      {last && <Act name={`Undo last move (${rupees(Math.abs(last.amount))}${last.amount < 0 ? ' back' : ''})`} run={() => removeEntry('move', last.id)} />}
      {problem && (
        <span role="alert" className="problem">
          {problem}
        </span>
      )}
    </div>
  )
}
