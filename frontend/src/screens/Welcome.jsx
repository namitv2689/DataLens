import { Link } from 'react-router'
import { Button } from '../parts/Button.jsx'
import { PanelGrid } from '../parts/Panel.jsx'
import { GROUPS } from '../screens.js'

export default function Welcome() {
  return (
    <>
      <title>DataLens</title>
      <div className="hero">
        <h1>All your business figures, explained</h1>
        <p>Upload a ledger and DataLens cleans it, charts it and shows the entries behind every number.</p>
        <Button to="/overview" look="glow">
          Open the overview
        </Button>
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
