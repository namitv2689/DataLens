import { saveStudentSettings } from '../../api.js'
import { useShared } from '../../state.js'
import { Panel } from '../Panel.jsx'
import { AmountForm } from './AmountForm.jsx'

/** The one thing DataLens has to know first. No figure of the living money is shown before it. */
export function StartMoney() {
  const { today } = useShared().student.view
  return (
    <Panel title="How much money do you have right now?" className="start-money" note="Add up your bank balance, UPI wallet and cash. Leave out money that belongs to your startup.">
      <AmountForm label="Money I have now (₹)" button="Start" send={(amount) => saveStudentSettings({ start: { amount, date: today } })} />
      <p className="muted">DataLens counts from today. You can change this later in Student settings.</p>
    </Panel>
  )
}
