import { useState } from 'react'
import { signIn, signUp } from '../api.js'
import { useShared } from '../state.js'

const SHORTEST_PASSWORD = 10

/** Stands in for any screen that needs an account, and opens that screen after signing in. */
export default function SignIn() {
  const { session, enter } = useShared()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState(session.problem ?? '')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      enter(await (creating ? signUp : signIn)(name, password))
    } catch (error) {
      setProblem(error.message)
      setBusy(false)
    }
  }

  return (
    <div className="screen sign-in">
      <title>Sign in | DataLens</title>
      <h1>{creating ? 'Create your account' : 'Sign in'}</h1>
      <p className="muted">Your files and figures are visible only to you.</p>
      <form className="panel" onSubmit={submit}>
        <label>
          Name
          <input
            className="field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            maxLength={60}
            required
          />
        </label>
        <label>
          Password
          <input
            className="field"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={creating ? 'new-password' : 'current-password'}
            aria-describedby={creating ? 'password-note' : undefined}
            maxLength={200}
            required
          />
        </label>
        {creating && (
          <p className="muted" id="password-note">
            {`At least ${SHORTEST_PASSWORD} characters. Keep it safe, because this page can’t send you a reminder.`}
          </p>
        )}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <button className="button solid" disabled={busy || !name.trim() || !password}>
          {creating ? 'Create account' : 'Sign in'}
        </button>
        {session.signup && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setCreating(!creating)
              setProblem('')
            }}
          >
            {creating ? 'I already have an account' : 'Create an account'}
          </button>
        )}
      </form>
    </div>
  )
}
