import { useEffect, useState } from 'react'
import { addTestRecord, getHealth, getTestRecords } from '../api.js'
import { Panel } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { useShared } from '../state.js'

/** Shows whether the frontend, backend and database can reach each other. */
export default function SystemCheck() {
  const { session } = useShared()
  const user = session?.user
  const [status, setStatus] = useState('loading')
  const [message, setMessage] = useState('Connecting to the backend…')
  const [records, setRecords] = useState([])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    Promise.all([getHealth(), user ? getTestRecords() : []])
      .then(([health, saved]) => {
        setStatus('ok')
        setMessage(health.message)
        setRecords(saved)
      })
      .catch(() => {
        setStatus('error')
        setMessage('Can’t reach the backend. Start it, then refresh this page.')
      })
  }, [user])

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    try {
      await addTestRecord(note)
      setNote('')
      setRecords(await getTestRecords())
    } catch {
      setSaveError('The record wasn’t saved. Check that the backend is running.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen title="System check" about="Whether the backend and the database are working.">
      <p className={`status ${status}`} role="status">
        {message}
      </p>
      {status === 'ok' && !user && <p className="muted">Sign in to test the database too.</p>}
      {status === 'ok' && user && (
        <Panel title="Database check" note="Save a test record. It should still be here after a refresh.">
          <form className="record-form" onSubmit={save}>
            <label htmlFor="note">Test record</label>
            <input
              id="note"
              className="field"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={200}
              placeholder="Type anything"
            />
            <button className="button solid" disabled={saving || !note.trim()}>
              Save
            </button>
          </form>
          {saveError && (
            <p role="alert" className="problem">
              {saveError}
            </p>
          )}
          {records.length === 0 ? (
            <p className="muted">No records saved yet.</p>
          ) : (
            <ul className="records">
              {records.map((record) => (
                <li key={record.id}>
                  <span>{record.note}</span>
                  <time className="muted" dateTime={record.created_at}>
                    {new Date(record.created_at).toLocaleString('en-IN')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </Screen>
  )
}
