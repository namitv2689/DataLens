import { useState } from 'react'
import { deleteFile, openFile } from '../api.js'
import { count } from '../lib/format.js'
import { Button } from './Button.jsx'

/** Every uploaded file. Calls onChange after one is opened or deleted. */
export function FileList({ files, onChange }) {
  const [asking, setAsking] = useState(null)
  const [problem, setProblem] = useState('')

  async function run(action, id) {
    setProblem('')
    try {
      await action(id)
      setAsking(null)
      await onChange()
    } catch (error) {
      setProblem(error.message)
    }
  }

  return (
    <>
      <ul className="files">
        {files.map((file) => (
          <li key={file.id}>
            <div>
              <strong>{file.name}</strong>
              <p className="muted">
                {file.row_count ? `${count(file.row_count)} records` : 'Choose a sheet'}
                {file.sheet && `, sheet ${file.sheet}`}
                {`, uploaded ${new Date(file.uploaded_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}
              </p>
            </div>
            {asking === file.id ? (
              <div className="actions" role="group" aria-label={`Delete ${file.name}?`}>
                <span>Delete this file and its records?</span>
                <Button look="solid" onClick={() => run(deleteFile, file.id)}>
                  Delete
                </Button>
                <Button onClick={() => setAsking(null)}>Keep</Button>
              </div>
            ) : (
              <div className="actions">
                {file.is_current ? (
                  <span className="muted">Open now</span>
                ) : (
                  <Button aria-label={`Open ${file.name}`} onClick={() => run(openFile, file.id)}>
                    Open
                  </Button>
                )}
                <Button aria-label={`Delete ${file.name}`} onClick={() => setAsking(file.id)}>
                  Delete
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </>
  )
}
