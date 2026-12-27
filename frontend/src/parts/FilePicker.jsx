import { useState } from 'react'
import { uploadFile } from '../api.js'
import { checkFile } from '../lib/file.js'

/** The upload box. Calls onUploaded with the file as the backend read it. */
export function FilePicker({ onUploaded }) {
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  async function choose(file) {
    if (!file || busy) return
    const problem = checkFile(file)
    if (problem) return setMessage({ problem: true, text: problem })
    setBusy(true)
    setMessage({ text: `Reading ${file.name}. A large Excel file can take up to a minute.` })
    try {
      const saved = await uploadFile(file)
      setMessage({ text: `${file.name} is imported.` })
      onUploaded(saved)
    } catch (error) {
      setMessage({ problem: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <label
      className={`drop ${over ? 'over' : ''} ${busy ? 'busy' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        choose(event.dataTransfer.files[0])
      }}
    >
      <svg viewBox="0 0 44 44" width="34" height="34" aria-hidden="true">
        <path d="M22 29V8M13 16l9-9 9 9M6 28v9h32v-9" />
      </svg>
      <strong>Upload a financial data file</strong>
      <span className="muted">CSV or Excel (.xlsx), up to 10 MB. Drag a file here or select one.</span>
      <input
        type="file"
        accept=".csv,.xlsx"
        disabled={busy}
        onChange={(event) => {
          choose(event.target.files[0])
          event.target.value = '' // so the same file can be chosen again after a fix
        }}
      />
      <span role="status" className={message?.problem ? 'problem' : ''}>
        {message?.text}
      </span>
    </label>
  )
}
