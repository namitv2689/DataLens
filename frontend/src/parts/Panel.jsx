/** The dark box that everything sits in. `size` is its width on a computer, out of 26. */
export function Panel({ title, note, size = 26, children, className = '', action }) {
  return (
    <section className={`panel span-${size} ${className}`}>
      {title && (
        <div className="panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {note && <p className="muted">{note}</p>}
      {children}
    </section>
  )
}

/** Lays out panels, and lights the edges of the ones near the pointer. */
export function PanelGrid({ children }) {
  function light(event) {
    for (const panel of event.currentTarget.querySelectorAll('.panel')) {
      const box = panel.getBoundingClientRect()
      panel.style.setProperty('--x', `${event.clientX - box.left}px`)
      panel.style.setProperty('--y', `${event.clientY - box.top}px`)
    }
  }
  return (
    <div className="grid" onPointerMove={light}>
      {children}
    </div>
  )
}
