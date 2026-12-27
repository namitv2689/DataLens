import { FIGURES } from '../lib/figures.js'
import { useShared } from '../state.js'

/** Opens the "Explain this figure" panel for one figure. */
export function ExplainButton({ figure, children, className = 'link' }) {
  const { openFigure } = useShared()
  return (
    <button
      type="button"
      className={className}
      onClick={() => openFigure(figure)}
      aria-label={`Explain ${FIGURES[figure].name}`}
    >
      {children ?? 'Explain this figure'}
    </button>
  )
}
