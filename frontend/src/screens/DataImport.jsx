import { useState } from 'react'
import { checkFile } from '../lib/file.js'
import { Value } from '../parts/Empty.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'

const METRICS = [
  ['Revenue, expenses and profit', 'segment, account, amount'],
  ['Margins', 'account, amount'],
  ['Year-on-year growth', 'posting_date, amount'],
  ['Return on investment (ROI)', 'invested_capital'],
]

function FilePicker() {
  const [message, setMessage] = useState(null)
  const [over, setOver] = useState(false)

  function choose(file) {
    if (!file) return setMessage(null)
    const problem = checkFile(file)
    setMessage(
      problem
        ? { problem: true, text: problem }
        : { text: `${file.name} is ready. Reading files isn’t available yet, so nothing has been uploaded.` },
    )
  }

  return (
    <label
      className={`drop ${over ? 'over' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        choose(event.dataTransfer.files[0])
      }}
    >
      <svg viewBox="0 0 44 44" width="34" height="34" aria-hidden="true">
        <path d="M22 29V8M13 16l9-9 9 9M6 28v9h32v-9" />
      </svg>
      <strong>Upload a financial data file</strong>
      <span className="muted">CSV or Excel (.xlsx), up to 10 MB. Drag a file here or select one.</span>
      <input type="file" accept=".csv,.xlsx" onChange={(event) => choose(event.target.files[0])} />
      <span role="status" className={message?.problem ? 'problem' : ''}>
        {message?.text}
      </span>
    </label>
  )
}

export default function DataImport() {
  return (
    <Screen
      title="Data import"
      about="Upload a ledger, confirm how each column is interpreted and review the records."
      next={{ to: '/data-quality', name: 'Proceed to data quality' }}
    >
      <PanelGrid>
        <FilePicker />
        <section className="current-file">
          <div>
            <h2>Current file</h2>
            <p>No file imported yet</p>
          </div>
          <dl>
            {['records', 'columns', 'issues to review'].map((name) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <Value />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <Panel
          size={16}
          title="Column identification"
          note="Data types are detected automatically. Amend a type where required."
        >
          <Table
            label="Column identification"
            minWidth={560}
            columns={[{ name: 'Column' }, { name: 'Data type' }, { name: 'Contents' }, { name: 'Issues' }]}
            rows={[]}
            empty="Each column in your file gets a row here."
          />
        </Panel>
        <Panel
          size={10}
          title="Metric availability"
          note="Metrics are calculated only where the file contains the required columns."
        >
          <Table
            label="Metric availability"
            minWidth={420}
            columns={[{ name: 'Metric' }, { name: 'Required columns' }, { name: 'Status' }]}
            rows={METRICS.map(([name, needs]) => ({ id: name, name, cells: [needs, 'No file'] }))}
          />
        </Panel>
        <Panel title="Data preview" note="The first records of the file, to check that it was read correctly.">
          <Table
            label="Data preview"
            minWidth={760}
            columns={[
              { name: 'entry_id' },
              { name: 'posting_date' },
              { name: 'segment' },
              { name: 'region' },
              { name: 'account' },
              { name: 'amount (₹)', number: true },
            ]}
            rows={[]}
            empty="Records appear here after a file is imported."
          />
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
