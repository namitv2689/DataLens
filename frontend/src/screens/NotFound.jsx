import { Button } from '../parts/Button.jsx'

export default function NotFound() {
  return (
    <div className="hero">
      <title>Page not found | DataLens</title>
      <h1>This page doesn’t exist</h1>
      <p>Check the address, or go back to the overview.</p>
      <Button to="/overview" look="glow">
        Open the overview
      </Button>
    </div>
  )
}
