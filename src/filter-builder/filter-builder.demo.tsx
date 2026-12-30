import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Table, type TableColumn } from '../table'
import { type Filter, FilterBuilder, type FilterField, matchesFilter } from '.'

const FIELDS = [
  { key: 'name', label: 'job', type: 'text' },
  {
    key: 'status',
    label: 'status',
    type: 'choice',
    options: [
      { value: 'waiting', label: 'waiting' },
      { value: 'running', label: 'running' },
      { value: 'done', label: 'done' },
      { value: 'failed', label: 'failed' },
    ],
  },
  { key: 'age', label: 'age in days', type: 'number' },
  { key: 'due', label: 'due', type: 'date' },
  { key: 'retried', label: 'retried', type: 'boolean' },
] as const satisfies readonly FilterField[]

interface Job {
  name: string
  status: 'waiting' | 'running' | 'done' | 'failed'
  age: number
  due: string | null
  retried: boolean
}

const JOBS: Job[] = [
  { name: 'resize photos', status: 'failed', age: 5, due: '2026-03-12', retried: true },
  { name: 'send invoices', status: 'done', age: 1, due: '2026-03-14', retried: false },
  { name: 'build search index', status: 'running', age: 0, due: null, retried: false },
  { name: 'import tide tables', status: 'failed', age: 9, due: '2026-03-08', retried: false },
  { name: 'clean old sessions', status: 'waiting', age: 4, due: '2026-03-20', retried: false },
  { name: 'back up photos', status: 'failed', age: 2, due: '2026-03-15', retried: true },
  { name: 'export report', status: 'done', age: 12, due: '2026-03-03', retried: true },
]

const COLUMNS: TableColumn<Job>[] = [
  { key: 'name', header: 'job' },
  { key: 'status', header: 'status' },
  { key: 'age', header: 'age in days', align: 'end' },
  { key: 'due', header: 'due', cell: (job) => job.due ?? 'no date' },
  { key: 'retried', header: 'retried', cell: (job) => (job.retried ? 'yes' : 'no') },
]

const START: Filter<(typeof FIELDS)[number]> = {
  match: 'all',
  rules: [
    { field: 'status', operator: 'is', value: 'failed' },
    {
      match: 'any',
      rules: [
        { field: 'age', operator: 'more-than', value: 3 },
        { field: 'retried', operator: 'yes' },
      ],
    },
  ],
}

function FilterBuilderDemo() {
  const [filter, setFilter] = useState(START)
  const rows = useMemo(() => JOBS.filter((job) => matchesFilter(job, filter, FIELDS)), [filter])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 32, width: '100%' }}>
      <FilterBuilder
        label="Show jobs that match"
        fields={FIELDS}
        value={filter}
        onValueChange={setFilter}
      />
      <Table
        caption={`${rows.length} of ${JOBS.length} jobs`}
        columns={COLUMNS}
        rows={rows}
        rowKey={(job) => job.name}
        emptyText="No job is like that"
      />
    </div>
  )
}

export default {
  title: 'FilterBuilder',
  order: 52.6,
  wide: true,
  note: 'Rules that people put together. Three strands: every rule is needed. Two: one of them is enough. A rule that is not finished is not connected.',
  code: `<FilterBuilder label="Show jobs that match" fields={fields} value={filter} onValueChange={setFilter} />

// here or on a server
const shown = jobs.filter((job) => matchesFilter(job, filter, fields))`,
  Demo: FilterBuilderDemo,
} satisfies Demo
