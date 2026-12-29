import { groupName, rupees } from '../lib/format.js'
import { useShared } from '../state.js'
import { EmptyPanel } from './Empty.jsx'

const unique = (names) => [...new Set(names)]

/** Net profit for every segment and region. The brighter a square, the higher the profit. A loss is red. */
export function ProfitGrid({ grid }) {
  const { openFigure } = useShared()
  if (!grid) return <EmptyPanel>Each segment and region in your ledger gets a square here, brighter where profit is higher.</EmptyPanel>
  if (!grid.length) return <EmptyPanel title="Not available">This ledger has no segments or regions.</EmptyPanel>
  const segments = unique(grid.map(({ segment }) => segment))
  const regions = unique(grid.map(({ region }) => region))
  const most = Math.max(1, ...grid.map(({ netProfit }) => Math.abs(netProfit ?? 0)))
  // Records of a ledger without regions have no region to name.
  const named = (name, all) => (name === null ? all : groupName(name))
  return (
    <div className="scroll" role="region" aria-label="Net profit by segment and region" tabIndex={0}>
      <table className="heat" style={{ minWidth: 84 + regions.length * 88 }}>
        <thead>
          <tr>
            <td />
            {regions.map((region) => (
              <th key={region} scope="col">
                {named(region, 'All regions')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {segments.map((segment) => (
            <tr key={segment}>
              <th scope="row">{named(segment, 'All segments')}</th>
              {regions.map((region) => {
                const value = grid.find((one) => one.segment === segment && one.region === region)?.netProfit
                if (typeof value !== 'number') {
                  return (
                    <td key={region}>
                      <span className="none">No entries</span>
                    </td>
                  )
                }
                const share = 0.12 + 0.88 * (Math.abs(value) / most)
                return (
                  <td key={region}>
                    <button
                      type="button"
                      className={share > 0.5 ? 'bright' : ''}
                      style={{ '--color': value < 0 ? 'var(--negative)' : 'var(--silver)', '--share': `${100 * share}%` }}
                      aria-label={`Explain net profit, ${named(segment, 'all segments')}, ${named(region, 'all regions')}: ${rupees(value)}`}
                      onClick={() => openFigure('netProfit', { ...(segment !== null && { segment }), ...(region !== null && { region }) })}
                    >
                      {rupees(value)}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
