import { useCallback, useRef, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { currentYear, wholeYear } from '../lib/period.js'
import { GROUPS } from '../screens.js'
import { SharedState } from '../state.js'
import { ExplainPanel } from './ExplainPanel.jsx'

/** What surrounds every screen: the header, the footer and the "Explain this figure" panel. */
export function Frame() {
  const { pathname } = useLocation()
  const [period, setPeriod] = useState(() => wholeYear(currentYear()))
  const [menuOpen, setMenuOpen] = useState(false)
  const [figure, setFigure] = useState(null)
  const [screen, setScreen] = useState(pathname)
  const openedFrom = useRef(null)

  // Moving to another screen closes the menu and the panel.
  if (screen !== pathname) {
    setScreen(pathname)
    setMenuOpen(false)
    setFigure(null)
  }

  const openFigure = (id) => {
    if (!figure) openedFrom.current = document.activeElement
    setFigure(id)
  }
  const closeFigure = useCallback(() => {
    setFigure(null)
    openedFrom.current?.focus()
  }, [])

  return (
    <SharedState value={{ period, setPeriod, openFigure }}>
      <div className={`app ${figure ? 'beside-panel' : ''}`}>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <header className="site-header">
          <div>
            <Link to="/" className="logo">
              <svg viewBox="0 0 28 28" width="24" height="24" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" />
                <path d="M19 19l6 6M8 14.5v-2M12 14.5v-6M16 14.5v-4" />
              </svg>
              DataLens
            </Link>
            <button
              type="button"
              className="button line menu-button"
              aria-expanded={menuOpen}
              aria-controls="menu"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              Menu
            </button>
            <nav id="menu" aria-label="Main" className={menuOpen ? 'open' : ''}>
              {GROUPS.map((group) => (
                <div key={group.name}>
                  <p>{group.name}</p>
                  {group.screens.map(({ path, name }) => (
                    <NavLink key={path} to={path} onClick={() => setMenuOpen(false)}>
                      {name}
                    </NavLink>
                  ))}
                </div>
              ))}
            </nav>
          </div>
        </header>
        <main id="content" tabIndex={-1}>
          <Outlet />
        </main>
        <footer>
          <Link to="/system-check">System check</Link>
          <span>Amounts in Indian rupees. ₹1 lakh = ₹1,00,000. Financial year: April to March.</span>
        </footer>
      </div>
      {figure && <ExplainPanel figure={figure} period={period} onClose={closeFigure} />}
      <ScrollRestoration />
    </SharedState>
  )
}
