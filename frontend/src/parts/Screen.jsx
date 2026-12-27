import { Button } from './Button.jsx'

/** The heading and the large rounded surface that every screen shares. `next` is the main action. */
export function Screen({ title, about, next, children }) {
  return (
    <div className="screen">
      <title>{`${title} | DataLens`}</title>
      <div className="screen-head">
        <div>
          <h1>{title}</h1>
          <p>{about}</p>
        </div>
        {next && (
          <Button to={next.to} look="glow">
            {next.name}
          </Button>
        )}
      </div>
      <div className="shell">{children}</div>
    </div>
  )
}
