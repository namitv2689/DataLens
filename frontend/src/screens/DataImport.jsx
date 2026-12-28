import { useEffect, useState } from 'react'
import { chooseSheet, getFile, getFiles } from '../api.js'
import { count } from '../lib/format.js'
import { metricRows } from '../lib/matches.js'
import { Button } from '../parts/Button.jsx'
import { ColumnMatcher } from '../parts/ColumnMatcher.jsx'
import { Value } from '../parts/Empty.jsx'
import { FileList } from '../parts/FileList.jsx'
import { FilePicker } from '../parts/FilePicker.jsx'
import { Panel, PanelGrid } from '../parts/Panel.jsx'
import { Preview } from '../parts/Preview.jsx'
import { Screen } from '../parts/Screen.jsx'
import { Table } from '../parts/Table.jsx'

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

async function loadFiles() {
  const all = await getFiles()
  const current = all.find((file) => file.is_current)
  return [all, current ? await getFile(current.id) : null]
}

export default function DataImport() {
  const [files, setFiles] = useState([])
  const [file, setFile] = useState(null)
  const [problem, setProblem] = useState('')

  const refresh = () =>
    loadFiles().then(
      ([all, current]) => {
        setFiles(all)
        setFile(current)
        setProblem('')
      },
      (error) => setProblem(error.message),
    )

  useEffect(() => {
    refresh()
  }, [])

  /** Shows a file that has just changed, then updates the list of files. */
  function show(changed) {
    setFile(changed)
    getFiles().then(setFiles, (error) => setProblem(error.message))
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
          <Panel title="Your files" note="Each original file is kept unchanged on this computer.">
            <FileList files={files} onChange={refresh} />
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
        <Panel
          size={16}
          title="Column identification"
          note={
            ready && file.columns.every((column) => column.kind === null)
              ? 'Data types appear once guess_kind in backend/column_types.py is written.'
              : 'What each column holds, and the cells that need a look.'
          }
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
            rows={metricRows(ready ? file : null).map(({ name, needs, status }) => ({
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
              ? 'Highlighted cells are missing or can’t be read. Select a column name to sort.'
              : 'The records as they are in the file. Select a column name to sort.'
          }
        >
          {file?.matches && !file.dates_read && (
            <p className="notice" style={{ marginTop: 14 }}>
              Dates are shown as they are written in the file, because read_date in backend/dates.py isn’t written yet.
              Once it is, select Confirm columns again. Your treatments on Data quality stay.
            </p>
          )}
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
