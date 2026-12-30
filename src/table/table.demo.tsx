import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { type Signal, Wire } from '..'
import { Button } from '../button'
import { RadioGroup } from '../radio-group'
import { Table, type TableColumn } from '.'

type Status = 'healthy' | 'slow' | 'down'

interface Service {
  name: string
  status: Status
  errors: number
  region: string
  /** Why it is not healthy. */
  why?: string
}

const SIGNALS: Record<Status, Signal> = { healthy: 'live', slow: 'strained', down: 'failed' }
const WIRE = { taper: false, swell: 0.5, sag: 4, gap: 4, every: 24 } as const

const start: Service[] = [
  { name: 'checkout', status: 'healthy', errors: 0.1, region: 'mumbai' },
  {
    name: 'search',
    status: 'slow',
    errors: 2.4,
    region: 'singapore',
    why: 'The index is being built again. Until it is done, an answer takes 900 ms instead of 120.',
  },
  {
    name: 'orders-db',
    status: 'down',
    errors: 38,
    region: 'mumbai',
    why: 'The disk is full since 09:40. New orders wait in a queue, and none of them is lost.',
  },
  { name: 'mail', status: 'healthy', errors: 0.4, region: 'frankfurt' },
  { name: 'image-resizer-with-a-much-longer-name', status: 'healthy', errors: 0, region: 'mumbai' },
]

const many: Service[] = Array.from({ length: 200 }, (_, i) => ({
  name: `worker-${i + 1}`,
  status: i % 17 === 0 ? 'down' : i % 5 === 0 ? 'slow' : 'healthy',
  errors: ((i * 37) % 100) / 10,
  region: ['mumbai', 'singapore', 'frankfurt'][i % 3] ?? 'mumbai',
}))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const views = ['rows', '200 rows', 'loading', 'empty', 'error'] as const

function TableDemo() {
  const [view, setView] = useState<(typeof views)[number]>('rows')
  const [services, setServices] = useState(start)

  const restart = async (name: string) => {
    await wait(1400)
    setServices((list) =>
      list.map((s) =>
        s.name === name ? { name, status: 'healthy', errors: 0.1, region: s.region } : s,
      ),
    )
  }

  const columns: TableColumn<Service>[] = [
    { key: 'name', header: 'service', sortBy: (s) => s.name },
    {
      key: 'status',
      header: 'status',
      sortBy: (s) => s.status,
      cell: (s) => (
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
          <span style={{ width: 44 }}>
            <Wire signal={SIGNALS[s.status]} options={WIRE} />
          </span>
          {s.status}
        </span>
      ),
    },
    {
      key: 'errors',
      header: 'error rate',
      align: 'end',
      sortBy: (s) => s.errors,
      cell: (s) => `${s.errors.toFixed(1)}%`,
    },
    { key: 'region', header: 'region', sortBy: (s) => s.region },
    {
      key: 'restart',
      header: <span className="dz-hidden">actions</span>,
      cell: (s) => (
        <Button
          variant="quiet"
          size="small"
          run={() => restart(s.name)}
          busyLabel="restarting"
          doneLabel="restarted"
          failedLabel="failed"
        >
          restart<span className="dz-hidden"> {s.name}</span>
        </Button>
      ),
    },
  ]

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Table
        caption="services in production"
        columns={columns}
        rows={view === 'empty' || view === 'loading' ? [] : view === '200 rows' ? many : services}
        rowKey={(s) => s.name}
        pinned
        hasDetail={(s) => s.why !== undefined}
        renderDetail={(s) => s.why}
        loading={view === 'loading'}
        error={view === 'error' ? 'The status service did not answer.' : undefined}
        onRetry={() => setView('rows')}
        emptyText="no services yet"
      />
    </div>
  )
}

export default {
  title: 'Table',
  order: 32,
  wide: true,
  note: 'Status is a wire you can read from across the room. Sort by any heading, and open a row to see why.',
  code: '<Table caption="services" columns={columns} rows={services} rowKey={(s) => s.name} />',
  Demo: TableDemo,
} satisfies Demo
