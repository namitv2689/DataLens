import { Link } from 'react-router'

/**
 * One button for the whole site. With `to` it is a link to another screen.
 * `look` is "glow" for the main action, "solid", or "line".
 */
export function Button({ to, look = 'line', className = '', ...rest }) {
  const classes = `button ${look} ${className}`
  return to ? <Link to={to} className={classes} {...rest} /> : <button type="button" className={classes} {...rest} />
}
