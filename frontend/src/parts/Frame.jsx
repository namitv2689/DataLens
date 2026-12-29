import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { getFiles, getLedger, getSession } from '../api.js'
import { currentYear, wholeYear } from '../lib/period.js'
import { GROUPS } from '../screens.js'
import SignIn from '../screens/SignIn.jsx'
import { SharedState, queryOf } from '../state.js'
import { ExplainPanel } from './ExplainPanel.jsx'

const OPEN_TO_ALL = ['/', '/sign-in', '/create-account', '/system-check']
const EVERYTHING = { period: null, segment: null, region: null }

/** Finds the open file, and its ledger once the columns are confirmed. */
async function findLedger() {
  const file = (await getFiles()).find((one) => one.is_current)
  if (!file) return { status: 'none' }
  if (!file.matched) return { status: 'unmatched', ledger: file }
  return { status: 'ready', ledger: await getLedger(file.id) }
}

/** What surrounds every screen: the header, the footer and the "Explain this figure" panel. */
export function Frame() {
  const { pathname } = useLocation()
  const [session, setSession] = useState(null)
  const [{ status, ledger, problem }, setFound] = useState({ status: 'loading' })
  const [chosen, setChosen] = useState(EVERYTHING)
  const [menuOpen, setMenuOpen] = useState(false)
  const [open, setOpen] = useState(null)
  const [screen, setScreen] = useState(pathname)
  const openedFrom = useRef(null)
  const latest = useRef(0)
  const fileId = useRef(null)

  // Moving to another screen closes the menu and the panel.
  if (screen !== pathname) {
    setScreen(pathname)
    setMenuOpen(false)
    setOpen(null)
  }

  const refreshLedger = useCallback(async () => {
    const turn = ++latest.current
    const found = await findLedger().catch((error) => ({ status: 'error', problem: error.message }))
    if (turn !== latest.current) return
    const { status: state, ledger: next } = found
    // The choices belong to one ledger. A segment can also disappear after a correction.
    setChosen((old) =>
      state !== 'ready' || next.id !== fileId.current
        ? EVERYTHING
        : {
            ...old,
            segment: next.segments.includes(old.segment) ? old.segment : null,
            region: next.regions.includes(old.region) ? old.region : null,
          },
    )
    fileId.current = next?.id ?? null
    setFound(found)
  }, [])

  const user = session?.user
  useEffect(() => {
    getSession().then(setSession, (error) => setSession({ user: null, problem: error.message }))
    const signedOut = () => setSession((old) => ({ ...old, user: null }))
    window.addEventListener('signed-out', signedOut)
    return () => window.removeEventListener('signed-out', signedOut)
  }, [])
  useEffect(() => {
    if (user) refreshLedger()
  }, [user, refreshLedger])

  const enter = (next) => {
    latest.current++
    fileId.current = null
    setFound({ status: 'loading' })
    setChosen(EVERYTHING)
    setOpen(null)
    setSession(next)
  }

  const scope = useMemo(
    () => ({ ...chosen, period: chosen.period ?? ledger?.period ?? wholeYear(currentYear()) }),
    [chosen, ledger],
  )
  const choose = (part) => setChosen((old) => ({ ...old, ...part }))

  /** `part` narrows the panel to a month, segment or region, whatever the filters say. */
  const openFigure = (figure, part) => {
    if (!open) openedFrom.current = document.activeElement
    setOpen({ figure, part })
  }
  const closeFigure = useCallback(() => {
    setOpen(null)
    openedFrom.current?.focus()
  }, [])

  const shared = {
    session,
    enter,
    status,
    ledger: status === 'ready' ? ledger : null,
    file: ledger,
    problem,
    refreshLedger,
    ...scope,
    scope,
    query: queryOf(scope),
    setPeriod: (period) => choose({ period }),
    setSegment: (segment) => choose({ segment }),
    setRegion: (region) => choose({ region }),
    resetFilters: () => setChosen(EVERYTHING),
    openFigure,
  }

  const locked = !user && !OPEN_TO_ALL.includes(pathname)

  return (
    <SharedState value={shared}>
      <div className={`app ${open ? 'beside-panel' : ''}`}>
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
          {!locked ? <Outlet /> : session && <SignIn />}
        </main>
        <footer>
          <span className="footer-links">
            {user && <Link to="/account">{`Account: ${user}`}</Link>}
            <Link to="/system-check">System check</Link>
          </span>
          <span>Amounts in Indian rupees. ₹1 lakh = ₹1,00,000. Financial year: April to March.</span>
        </footer>
      </div>
      {open && user && <ExplainPanel figure={open.figure} part={open.part} onClose={closeFigure} />}
      <ScrollRestoration />
    </SharedState>
  )
}
