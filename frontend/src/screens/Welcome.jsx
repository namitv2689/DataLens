import { Link } from 'react-router'
import { Button } from '../parts/Button.jsx'
import { PanelGrid } from '../parts/Panel.jsx'
import { GROUPS } from '../screens.js'
import { useShared } from '../state.js'

export default function Welcome() {
  const { session, student } = useShared()
  const noStartup = student.view?.settings.startup === false
  return (
    <>
      <title>DataLens</title>
      <div className="hero">
        <h1>All your business figures, explained</h1>
        <p>Upload a ledger and DataLens cleans it, charts it and shows the entries behind every number.</p>
        <div className="hero-actions">
          {session?.user && (
            <Button to="/overview" look="glow">
              Open the overview
            </Button>
          )}
          {session && !session.user && session.signup && (
            <Button to="/create-account" look="glow">
              Create an account
            </Button>
          )}
          {session && !session.user && (
            <Button to="/sign-in" look={session.signup ? 'line' : 'glow'}>
              Sign in
            </Button>
          )}
          <Button to="/student">I’m a student</Button>
        </div>
      </div>
      <div className="screen">
        <div className="shell">
          <Link to="/student" className="for-students">
            <div>
              <h2>For students</h2>
              <p>
                {noStartup
                  ? 'Make your monthly money last, and see what you can safely spend each day.'
                  : 'Make your monthly money last, and find out how much of it a startup could safely have.'}
              </p>
              <span className="button">Open the student area</span>
            </div>
            <div className="two-pockets" aria-hidden="true">
              <p>
                <span>Living money</span>Rent, food, travel
              </p>
              <svg viewBox="0 0 28 28" width="34" height="34">
                <path d={noStartup ? 'M4 14h20l-6-6M24 14l-6 6' : 'M4 10h20l-5-5M24 18H4l5 5'} />
              </svg>
              <p>
                <span>{noStartup ? 'Each day' : 'Startup money'}</span>
                {noStartup ? 'What is safe to spend' : 'Stock, sales, profit'}
              </p>
            </div>
          </Link>
          <PanelGrid>
            {GROUPS.flatMap((group) =>
              group.screens.map((screen) => (
                <Link key={screen.path} to={screen.path} className="panel guide">
                  <span className="muted">{group.name}</span>
                  <h2>{screen.name}</h2>
                  <p>{screen.about}</p>
                </Link>
              )),
            )}
          </PanelGrid>
        </div>
      </div>
    </>
  )
}
