import { useEffect, useState } from 'react'
import { getFiles } from '../api.js'
import { Button } from './Button.jsx'

/** Stands in for a figure that does not exist yet. Shows the figure once there is one. */
export function Value({ children }) {
  if (children !== null && children !== undefined) return children
  return (
    <span className="no-value">
      <span aria-hidden="true">–</span>
      <span className="sr-only">No data yet</span>
    </span>
  )
}

/** The message at the top of a screen that has nothing to show yet. */
export function NoData({ children }) {
  const [file, setFile] = useState(null)

  useEffect(() => {
    // Without the backend, the usual message below is still right.
    getFiles().then((files) => setFile(files.find((f) => f.is_current)), () => {})
  }, [])

  return (
    <div className="no-data">
      <p>
        <strong>{file ? `${file.name} is imported` : 'No data yet'}</strong>
        {file ? 'This screen isn’t connected to your ledger yet, so its figures stay empty.' : children}
      </p>
      <Button to="/data-import" look="solid">
        {file ? 'View the records' : 'Import a ledger'}
      </Button>
    </div>
  )
}

/** The message inside one panel. */
export function EmptyPanel({ children }) {
  return (
    <div className="empty">
      <strong>No data yet</strong>
      <p>{children}</p>
    </div>
  )
}
