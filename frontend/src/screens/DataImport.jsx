import { useEffect, useState } from 'react'
import { chooseSheet, getAccounts, getFile, getFiles } from '../api.js'
import { count } from '../lib/format.js'
import { metricRows } from '../lib/matches.js'
import { AccountLines } from '../parts/AccountLines.jsx'
import { Button } from '../parts/Button.jsx'
import { ColumnMatcher } from '../parts/ColumnMatcher.jsx'
import { Value } from '../parts/Empty.jsx'
import { FileList } from '../parts/FileList.jsx'
import { FilePicker } from '../parts/FilePicker.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Preview } from '../parts/Preview.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'
import { useShared } from '../state.js'

const KINDS = { date: 'Date', amount: 'Amount', category: 'Category', text: 'Text' }

function CurrentFile({ file }) {
  const ready = file?.columns.length > 0
  const figures = [
    ['records', ready ? file.row_count : null],
    ['columns', ready ? file.columns.length : null],
    ['cells to review', file?.matches ? file.columns.reduce((sum, column) => sum + column.issues, 0) : null],
  ]
  return (
    <section className="current-file">
      <div>
        <h2>Current file</h2>
        <p>{file ? file.name : 'No file imported yet'}</p>
      </div>
      <dl>
        {figures.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <Value>{count(value)}</Value>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function SheetChoice({ file, onChosen }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function choose(sheet) {
    setBusy(true)
    setProblem('')
    try {
      onChosen(await chooseSheet(file.id, sheet))
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title={file.sheet ? 'Sheet' : 'Choose a sheet'}
      note={file.sheet ? `Showing ${file.sheet}. You can switch to another sheet.${file.fixes ? ' Switching removes the treatments you chose for this file on Data quality.' : ''}` : 'This file has several sheets. Which one holds the ledger?'}
    >
      <div className="actions" style={{ marginTop: 14 }}>
        {file.sheets.map((sheet) => (
          <Button
            key={sheet}
            look={sheet === file.sheet ? 'solid' : 'line'}
            aria-pressed={sheet === file.sheet}
            disabled={busy || sheet === file.sheet}
            onClick={() => choose(sheet)}
          >
            {sheet}
          </Button>
        ))}
      </div>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </Panel>
  )
}

const columnRows = (file) =>
  file.columns.map((column) => ({
    id: column.name,
    name: column.name,
    cells: [
      KINDS[column.kind] ?? 'Not detected yet',
      column.examples.join(', ') || null,
      count(column.blank),
      file.matches ? count(column.issues) : null,
    ],
  }))

/** The open file, and its accounts once the columns are confirmed. */
async function loadFile(id) {
  if (!id) return [null, null]
  const file = await getFile(id)
  return [file, file.matches ? await getAccounts(id) : null]
}

async function loadFiles() {
  const all = await getFiles()
  const current = all.find((file) => file.is_current)
  return [all, ...(await loadFile(current?.id))]
}

export default function DataImport() {
  const [files, setFiles] = useState([])
  const [file, setFile] = useState(null)
  const [accounts, setAccounts] = useState(null)
  const [problem, setProblem] = useState('')
  const { refreshLedger } = useShared()

  const refresh = () =>
    loadFiles().then(
      ([all, current, sorted]) => {
        setFiles(all)
        setFile(current)
        setAccounts(sorted)
        setProblem('')
      },
      (error) => setProblem(error.message),
    )

  useEffect(() => {
    refresh()
  }, [])

  /** Shows a file that has just changed, then everything that depends on it. */
  function show(changed) {
    setFile(changed)
    setAccounts(null)
    refresh()
    refreshLedger()
  }

  async function changeFiles() {
    await refresh()
    refreshLedger()
  }

  const ready = file?.columns.length > 0

  return (
    <Screen
      title="Data import"
      about="Upload a ledger, confirm which column is which and review the records."
      next={{ to: '/data-quality', name: 'Proceed to data quality' }}
    >
      {problem && (
        <p role="alert" className="notice problem">
          {problem}
        </p>
      )}
      <PanelGrid>
        <FilePicker onUploaded={show} />
        <CurrentFile file={file} />
        {files.length > 0 && (
          <Panel title="Your files" note="Each original file is kept unchanged.">
            <FileList files={files} onChange={changeFiles} />
          </Panel>
        )}
        {file?.sheets.length > 1 && <SheetChoice key={`sheets-${file.id}`} file={file} onChosen={show} />}
        {ready && (
          <Panel
            title="Match the columns"
            note={
              file.header_row
                ? `The column names come from row ${file.header_row} of the file. Check each suggestion, then confirm.`
                : 'No row of column names was found, so the columns are numbered. Choose which is which, then confirm.'
            }
          >
            <ColumnMatcher key={`${file.id}-${file.sheet}`} file={file} onSaved={show} />
          </Panel>
        )}
        {accounts?.accounts.length > 0 && (
          <Panel
            title="Sort the accounts"
            note="Which line of the profit and loss statement each account belongs to. DataLens suggests one from the name. Check them, because every figure depends on it."
          >
            <AccountLines
              key={file.id}
              fileId={file.id}
              {...accounts}
              onSaved={(next) => {
                setAccounts(next)
                refreshLedger()
              }}
            />
          </Panel>
        )}
        <Panel
          size={16}
          title="Column identification"
          note="What each column holds, and the cells that need a look."
        >
          <Table
            label="Column identification"
            minWidth={620}
            columns={[
              { name: 'Column' },
              { name: 'Data type' },
              { name: 'Examples' },
              { name: 'Blank cells', number: true },
              { name: 'To review', number: true },
            ]}
            rows={ready ? columnRows(file) : []}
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
            rows={metricRows(ready ? file : null, accounts?.accounts).map(({ name, needs, status }) => ({
              id: name,
              name,
              cells: [needs, status],
            }))}
          />
        </Panel>
        <Panel
          title="Data preview"
          note={
            file?.matches
              ? 'Dates are read with the day first, so 03-04-2026 is 3 April. Highlighted cells are missing or can’t be read. Select a column name to sort.'
              : 'The records as they are in the file. Select a column name to sort.'
          }
        >
          {ready ? (
            <Preview key={`${file.id}-${file.sheet}`} file={file} />
          ) : (
            <p className="empty-row">Records appear here after a file is imported.</p>
          )}
        </Panel>
      </PanelGrid>
    </Screen>
  )
}
