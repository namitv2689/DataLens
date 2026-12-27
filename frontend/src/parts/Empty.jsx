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
  return (
    <div className="no-data">
      <p>
        <strong>No data yet</strong>
        {children}
      </p>
      <Button to="/data-import" look="solid">
        Import a ledger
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
