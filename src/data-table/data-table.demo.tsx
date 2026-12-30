import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { type Filter, FilterBuilder, type FilterField } from '../filter-builder'
import { Status } from '../status'
import { DataTable, type DataTableColumn, type DataTableQuery } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type State = 'healthy' | 'slow' | 'down'

interface Job {
  id: string
  state: State
  took: number
  region: string
  tries: number
}

const SIGNALS: Record<State, Signal> = { healthy: 'live', slow: 'strained', down: 'failed' }
const kinds = ['resize-images', 'send-mail', 'bill-customers', 'index-search', 'sync-calendar']

const jobs: Job[] = Array.from({ length: 137 }, (_, i) => ({
  id: `${kinds[i % kinds.length]}-${i + 1}`,
  state: i % 17 === 4 ? 'down' : i % 6 === 2 ? 'slow' : 'healthy',
  took: ((i * 7919) % 9000) + 40,
  region: ['mumbai', 'singapore', 'frankfurt'][i % 3] ?? 'mumbai',
  tries: (i * 5) % 4,
}))

const columns: DataTableColumn<Job>[] = [
  { key: 'id', header: 'job', sortBy: (job) => job.id },
  {
    key: 'state',
    header: 'state',
    sortBy: (job) => job.state,
    cell: (job) => <Status signal={SIGNALS[job.state]}>{job.state}</Status>,
  },
  {
    key: 'took',
    header: 'took',
    align: 'end',
    sortBy: (job) => job.took,
    cell: (job) => `${job.took.toLocaleString('en')} ms`,
  },
  { key: 'region', header: 'region', sortBy: (job) => job.region },
  { key: 'tries', header: 'tries', align: 'end', sortBy: (job) => job.tries },
]

const fields = [
  {
    key: 'state',
    label: 'state',
    type: 'choice',
    options: ['healthy', 'slow', 'down'].map((value) => ({ value, label: value })),
  },
  { key: 'took', label: 'took (ms)', type: 'number' },
  { key: 'region', label: 'region', type: 'text' },
] satisfies FilterField[]

const slowOnes: Filter = {
  match: 'all',
  rules: [{ field: 'took', operator: 'more-than', value: 1000 }],
}

function All() {
  const [rows, setRows] = useState(jobs)
  const [filter, setFilter] = useState(slowOnes)
  const remove = (gone: (job: Job) => boolean) => setRows((now) => now.filter((job) => !gone(job)))
  return (
    <>
      <FilterBuilder
        label="Jobs that match"
        fields={fields}
        value={filter}
        onValueChange={setFilter}
      />
      <DataTable
        caption="jobs, all in the browser"
        filter={filter}
        filterFields={fields}
        columns={columns}
        rows={rows}
        rowKey={(job) => job.id}
        selectable
        pinned
        searchable
        hideable
        defaultHiddenColumns={['tries']}
        pageSize={6}
        hasDetail={(job) => job.state !== 'healthy'}
        renderDetail={(job) =>
          job.state === 'down'
            ? `It ended with “connection refused” in ${job.region}.`
            : `It waited for a free worker in ${job.region}.`
        }
        bulkActions={[
          {
            label: 'delete',
            busyLabel: 'deleting',
            run: async (selected) => {
              await wait(1200)
              remove((job) => selected === 'all' || selected.includes(job.id))
            },
          },
        ]}
        rowActions={(job) => [
          { label: 'Run again', onSelect: () => {} },
          { separator: true },
          { label: 'Delete', danger: true, onSelect: () => remove((other) => other === job) },
        ]}
      />
    </>
  )
}

/** Stands in for a server: 4,210 rows, and it only ever answers with one page. */
const TOTAL = 4210
function answer({ page, pageSize, search }: DataTableQuery) {
  const all = search ? jobs.filter((job) => job.id.includes(search)) : jobs
  const count = search ? all.length : TOTAL
  const from = (page - 1) * pageSize
  const rows = Array.from({ length: Math.min(pageSize, count - from) }, (_, i) => {
    const like: Job | undefined = all[(from + i) % all.length]
    const { state = 'down', took = 0, region = '', tries = 0 } = like ?? {}
    return { id: `job-${from + i + 1}`, state, took, region, tries }
  })
  return { rows, count }
}

function Paged() {
  const first = answer({ page: 1, pageSize: 5, search: '', sort: null })
  const [{ rows, count }, setAnswer] = useState<{ rows: Job[]; count: number }>(first)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  return (
    <DataTable
      caption="jobs, one page at a time from a server"
      columns={columns}
      rows={rows}
      rowKey={(job) => job.id}
      loading={loading}
      selectable
      pageSize={5}
      page={page}
      rowCount={count}
      onQueryChange={async (query) => {
        setPage(query.page)
        setLoading(true)
        await wait(700)
        setAnswer(answer(query))
        setLoading(false)
      }}
    />
  )
}

function DataTableDemo() {
  return (
    <div style={{ display: 'grid', gap: 48, width: '100%', minWidth: 0 }}>
      <All />
      <Paged />
    </div>
  )
}

export default {
  title: 'DataTable',
  order: 91,
  wide: true,
  note: 'A Table with search, filters, choice, pages and menus. Turn on what you need.',
  code: '<DataTable caption="jobs" columns={columns} rows={jobs} rowKey={(j) => j.id} selectable searchable pageSize={10} />',
  Demo: DataTableDemo,
} satisfies Demo
