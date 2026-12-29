import { useState } from 'react'
import { useNavigate } from 'react-router'
import { saveStudentSettings } from '../../api.js'
import { readAmount } from '../../lib/student.js'
import { Button } from '../../parts/Button.jsx'
import { Panel, PanelGrid } from '../../parts/Panel.jsx'
import { Screen } from '../../parts/Screen.jsx'
import { useShared } from '../../state.js'

export default function StudentSettings() {
  const { view, run } = useShared().student
  const { settings, startup_saved: saved } = view
  const navigate = useNavigate()
  const [problem, setProblem] = useState('')

  async function turn(startup) {
    try {
      await run(saveStudentSettings({ startup }))
      if (startup) {
        navigate('/student/startup', {
          state: { notice: saved ? 'My startup is back, with everything you saved.' : 'My startup is on. Start by adding what you sell.' },
        })
      }
    } catch (error) {
      setProblem(error.message)
    }
  }

  return (
    <Screen title="Student settings" about="Choose what your student area shows.">
      <PanelGrid>
        <Panel title="My startup">
          <p className="muted" role="status">
            {settings.startup
              ? 'On. My startup is in the menu, and your two pockets are linked.'
              : settings.startup === false
                ? `Hidden. Turn it on whenever you start something.${saved ? ' Your startup entries are saved.' : ''}`
                : 'You haven’t answered yet.'}
          </p>
          <div className="actions">
            {settings.startup ? (
              <Button onClick={() => turn(false)}>Hide My startup</Button>
            ) : (
              <Button look="solid" onClick={() => turn(true)}>
                Turn on My startup
              </Button>
            )}
            {problem && (
              <span role="alert" className="problem">
                {problem}
              </span>
            )}
          </div>
          <p className="small-print">Hiding it never deletes anything.</p>
        </Panel>
        <Panel title="The money you started with" note="Your living money is counted from this day. Older expenses only show in their month.">
          <SettingsForm
            fields={[
              { name: 'Money I had (₹)', key: 'amount', money: true, value: settings.start?.amount },
              { name: 'On this day', key: 'date', type: 'date', max: view.today, value: settings.start?.date ?? view.today },
            ]}
            save={(start) => run(saveStudentSettings({ start }))}
          />
        </Panel>
        {settings.startup && (
          <Panel title="About your startup" note="The name and address appear on the bills you give to customers.">
            <SettingsForm
              fields={[
                { name: 'Name', key: 'startup_name', value: settings.startup_name },
                { name: 'What it does', key: 'startup_about', value: settings.startup_about },
                { name: 'Address or contact', key: 'startup_address', value: settings.startup_address },
              ]}
              save={(changes) => run(saveStudentSettings(changes))}
            />
          </Panel>
        )}
      </PanelGrid>
    </Screen>
  )
}

/** A few boxes that are saved together. fields: [{ name, key, value, money?, type?, max? }] */
function SettingsForm({ fields, save }) {
  const [typed, setTyped] = useState(() => Object.fromEntries(fields.map(({ key, value }) => [key, String(value ?? '')])))
  const [message, setMessage] = useState(null)

  async function submit(event) {
    event.preventDefault()
    try {
      await save(Object.fromEntries(fields.map(({ key, money }) => [key, money ? readAmount(typed[key]) : typed[key]])))
      setMessage({ text: 'Saved.' })
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    }
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      {fields.map(({ name, key, money, type = 'text', max }) => (
        <div key={key}>
          <label htmlFor={`setting-${key}`}>{name}</label>
          <input
            id={`setting-${key}`}
            className="field"
            type={type}
            max={max}
            inputMode={money ? 'decimal' : undefined}
            maxLength={type === 'text' ? 200 : undefined}
            autoComplete="off"
            value={typed[key]}
            onChange={(event) => {
              setTyped({ ...typed, [key]: event.target.value })
              setMessage(null)
            }}
          />
        </div>
      ))}
      <div className="actions">
        <button className="button solid">Save</button>
        <span role="status" className={message?.problem ? 'problem' : 'muted'}>
          {message?.text}
        </span>
      </div>
    </form>
  )
}
