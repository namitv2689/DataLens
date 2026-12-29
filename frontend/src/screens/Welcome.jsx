import { Link } from 'react-router'
import { Button } from '../parts/Button.jsx'
import { PanelGrid } from '../parts/Panel.jsx'
import { GROUPS } from '../screens.js'
import { useShared } from '../state.js'

export default function Welcome() {
  const { session } = useShared()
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
        </div>
      </div>
      <div className="screen">
        <div className="shell">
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
