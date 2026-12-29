import { useEffect, useRef } from 'react'
import { Button } from './Button.jsx'

/** The panel that slides in beside a screen. `about` names what it shows, so that a change moves the focus to it. */
export function SidePanel({ label, title, about, onClose, children, className = '' }) {
  const closeButton = useRef(null)
  const panel = useRef(null)

  useEffect(() => {
    closeButton.current.querySelector('button').focus({ preventScroll: true })
    panel.current.scrollTop = 0
  }, [about])

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside className={`explain ${className}`} aria-labelledby="explain-title" ref={panel}>
      <div className="explain-head" ref={closeButton}>
        <span className="muted">{label}</span>
        <Button onClick={onClose}>Close</Button>
      </div>
      <h2 id="explain-title">{title}</h2>
      {children}
    </aside>
  )
}
