import { useShared } from '../../state.js'

/** Opens the side panel for one figure of the student area. `extra` holds what the figure depends on, such as `need`. */
export function ExplainStudent({ figure, about, ...extra }) {
  const { openStudent } = useShared()
  return (
    <button type="button" className="link" onClick={() => openStudent({ figure, ...extra })} aria-label={`Explain ${about}`}>
      Explain this figure
    </button>
  )
}
