import { EmptyPanel, NoData, Value } from '../parts/Empty.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'

const SUMMARY = [
  ['Records received', 'Every row in the file'],
  ['Records retained', 'After the treatments you choose'],
  ['Fields completed', 'The share of cells that hold a value'],
  ['Records affected by an issue', 'Across every type of issue'],
]

const CHECKS = [
  {
    name: 'Duplicate records',
    why: 'Every field matches another record, so its amount would be counted twice.',
    choices: 'remove duplicates, or retain all',
  },
  {
    name: 'Missing values',
    why: 'A field such as the region is empty, so the amount cannot be placed.',
    choices: 'complete from the reference, mark as unallocated, or exclude',
  },
  {
    name: 'Dates in a second format',
    why: 'Some dates are written differently from the rest of the file.',
    choices: 'convert to the standard format, or exclude',
  },
  {
    name: 'Amounts stored as text',
    why: 'These values cannot be added until they are converted to numbers.',
    choices: 'convert to numbers, or exclude',
  },
  {
    name: 'Unusually high costs',
    why: 'More than twice the typical amount for the same account, segment and region.',
    choices: 'retain and flag, or exclude',
  },
]

export default function DataQuality() {
  return (
    <Screen
      title="Data quality"
      about="Review each issue found in the ledger and confirm how it should be treated."
      next={{ to: '/overview', name: 'View overview' }}
    >
      <NoData>Import a ledger and DataLens runs the checks below.</NoData>
      <div className="strip four">
        {SUMMARY.map(([name, note]) => (
          <section key={name} className="panel">
            <div className="key-figure">
              <h3>{name}</h3>
              <div className="figure">
                <Value />
              </div>
              <p className="muted">{note}</p>
            </div>
          </section>
        ))}
      </div>
      <PanelGrid>
        <Panel size={16} title="Checks on every ledger" note="You decide how each issue is treated. The original file is not altered.">
          <ul className="checks">
            {CHECKS.map((check) => (
              <li key={check.name}>
                <span className="count">
                  <Value />
                </span>
                <div>
                  <h3>{check.name}</h3>
                  <p className="muted">{check.why}</p>
                  <p>Your choices: {check.choices}.</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel size={10} title="Treatment register" note="A record of each decision, for audit purposes.">
          <EmptyPanel>Each decision you make is recorded here, with its effect on the totals.</EmptyPanel>
        </Panel>
        <Panel title="Effect on sample records">
          <Table
            label="Effect on sample records"
            minWidth={620}
            columns={[
              { name: 'Reference' },
              { name: 'Column' },
              { name: 'Value received' },
              { name: 'Value after treatment' },
            ]}
            rows={[]}
            empty="Records are shown here before and after treatment."
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
