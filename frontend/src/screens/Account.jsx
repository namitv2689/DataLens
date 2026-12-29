import { useState } from 'react'
import { useNavigate } from 'react-router'
import { changePassword, deleteAccount, getSession, signOut } from '../api.js'
import { Button } from '../parts/Button.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { useShared } from '../state.js'

/** A short form with password boxes. `run` gets what was typed, in order. */
function PasswordForm({ fields, button, done, run }) {
  const [typed, setTyped] = useState(fields.map(() => ''))
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      await run(...typed)
      setTyped(fields.map(() => ''))
      setMessage({ text: done })
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="password-form" onSubmit={submit}>
      {fields.map(({ name, kind }, i) => (
        <label key={name}>
          {name}
          <input
            className="field"
            type="password"
            autoComplete={kind}
            maxLength={200}
            value={typed[i]}
            onChange={(event) => setTyped(typed.with(i, event.target.value))}
            required
          />
        </label>
      ))}
      <div className="actions">
        <button className="button solid" disabled={busy || typed.includes('')}>
          {button}
        </button>
        <span role="status" className={message?.problem ? 'problem' : 'muted'}>
          {message?.text}
        </span>
      </div>
    </form>
  )
}

export default function Account() {
  const { session, enter } = useShared()
  const [problem, setProblem] = useState('')
  const navigate = useNavigate()

  async function leave() {
    // Reads the session again, because deleting the last account can open sign-up.
    const next = await getSession().catch(() => ({ user: null, signup: session.signup }))
    await navigate('/')
    enter(next)
  }

  return (
    <Screen title="Account" about={`Signed in as ${session.user}.`}>
      <PanelGrid>
        <Panel size={16} title="Change password" note="Other devices are signed out when the password changes.">
          <PasswordForm
            fields={[
              { name: 'Current password', kind: 'current-password' },
              { name: 'New password, at least 10 characters', kind: 'new-password' },
            ]}
            button="Change password"
            done="Password changed."
            run={changePassword}
          />
        </Panel>
        <Panel size={10} title="Sign out" note="Your files stay in DataLens for the next time you sign in.">
          <div className="actions" style={{ marginTop: 14 }}>
            <Button onClick={() => signOut().then(leave, (error) => setProblem(error.message))}>Sign out</Button>
            {problem && (
              <span role="alert" className="problem">
                {problem}
              </span>
            )}
          </div>
        </Panel>
        <Panel
          title="Delete account"
          note="This removes your account, every file you uploaded, every treatment and everything in the student area. It can’t be undone."
        >
          <PasswordForm
            fields={[{ name: 'Password', kind: 'current-password' }]}
            button="Delete account and files"
            done=""
            run={async (password) => {
              await deleteAccount(password)
              await leave()
            }}
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
