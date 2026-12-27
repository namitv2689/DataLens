import { useEffect, useState } from 'react'
import { addTestRecord, getHealth, getTestRecords } from './api.js'

export default function App() {
  const [status, setStatus] = useState('loading')
  const [message, setMessage] = useState('Connecting to the backend…')
  const [records, setRecords] = useState([])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    Promise.all([getHealth(), getTestRecords()])
      .then(([health, saved]) => {
        setStatus('ok')
        setMessage(health.message)
        setRecords(saved)
      })
      .catch(() => {
        setStatus('error')
        setMessage('Can’t reach the backend. Start it, then refresh this page.')
      })
  }, [])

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
    <main>
      <h1>DataLens</h1>
      <p className={`status ${status}`} role="status">
        {message}
      </p>

      {status === 'ok' && (
        <section>
          <h2>Database check</h2>
          <form onSubmit={save}>
            <label htmlFor="note">Test record</label>
            <div className="row">
              <input
                id="note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={200}
                placeholder="Type anything"
              />
              <button disabled={saving || !note.trim()}>Save</button>
            </div>
          </form>
          {saveError && <p role="alert">{saveError}</p>}
          {records.length === 0 ? (
            <p className="muted">No records saved yet.</p>
          ) : (
            <ul>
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
        </section>
      )}
    </main>
  )
}
