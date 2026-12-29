import { FIGURES } from '../lib/figures.js'
import { useShared } from '../state.js'

/** Opens the "Explain this figure" panel for one figure. `part` narrows it to a segment, region or period. */
export function ExplainButton({ figure, part, children, className = 'link' }) {
  const { openFigure } = useShared()
  return (
    <button
      type="button"
      className={className}
      onClick={() => openFigure(figure, part)}
      aria-label={children ? undefined : `Explain ${FIGURES[figure].name}`}
    >
      {children ?? 'Explain this figure'}
    </button>
  )
}
