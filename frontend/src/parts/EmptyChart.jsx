/**
 * A chart's frame before it has data: its axes and labels, and no marks.
 * The charts themselves are drawn here once figures exist.
 */
export function EmptyChart({ label, unit, across, labels, height = 240, minWidth }) {
  return (
    <div className="chart-box">
      <div className="scroll">
        <figure className="chart" aria-label={`${label}. No data yet.`} style={{ minWidth }}>
          <div className="unit">{unit}</div>
          <div className="plot" style={{ height }} />
          <div className="ticks" aria-hidden="true">
            {labels.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </div>
          <figcaption>{across}</figcaption>
        </figure>
      </div>
      <strong style={{ bottom: height / 2 + 50 }} aria-hidden="true">
        No data yet
      </strong>
    </div>
  )
}
