import { Outlet, useLocation } from 'react-router'
import { Button } from '../../parts/Button.jsx'
import { useShared } from '../../state.js'

/** Waits for the student's entries, and says what went wrong when they can't be read. */
export function StudentArea() {
  const { student } = useShared()
  const { state } = useLocation()
  if (student.view) {
    return (
      <>
        {state?.notice && (
          <p className="screen student-notice" role="status">
            <span className="notice">{state.notice}</span>
          </p>
        )}
        <Outlet />
      </>
    )
  }
  return (
    <div className="screen">
      <div className="no-data" role="status">
        {student.problem ? (
          <>
            <p>
              <strong>Your student area couldn’t be loaded</strong>
              {student.problem}
            </p>
            <Button look="solid" onClick={() => window.location.reload()}>
              Try again
            </Button>
          </>
        ) : (
          <p className="muted">Opening your student area…</p>
        )}
      </div>
    </div>
  )
}
