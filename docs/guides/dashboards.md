---

title: Data and dashboards
description: A side bar, numbers, charts, tables with search and pages, and loading and failure.
order: 7
---

# Data and dashboards

## Numbers and charts

```tsx
import { Chart, Donut, Meter, Stat } from '@0xrnp/dotzy'

const weeks = [
  { week: 'W1', ok: 1200, errors: 8 },
  { week: 'W2', ok: 1900, errors: 21 },
  { week: 'W3', ok: 1700, errors: 5 },
]

export function Overview() {
  return (
    <>
      <Stat label="requests" value={4800} change="12% up on last week" />
      <Meter label="disk" value={82} warnAbove={75} failAbove={90} />
      <Chart
        label="requests each week"
        data={weeks}
        x="week"
        series={[
          { key: 'ok', label: 'answered' },
          { key: 'errors', label: 'errors', color: 'hot' },
        ]}
      />
      <Donut
        label="traffic by client"
        parts={[
          { key: 'web', label: 'web', value: 61 },
          { key: 'phone', label: 'phone', value: 39 },
        ]}
      />
    </>
  )
}
```

`Sparkline` is a small line for a table cell. Give `loading` to a chart while its
data is on the way, and `thresholds` to draw a limit.

## Tables

`Table` shows rows and sorts. `DataTable` adds search, pages, choosing, hiding
columns and row menus. Give each column a `sortBy` to make it sortable.

```tsx
import { DataTable, Status } from '@0xrnp/dotzy'

type Service = { id: string; name: string; up: boolean; latency: number }

export function Services({
  rows,
  error,
  loading,
  reload,
}: {
  rows: Service[]
  error: string | undefined
  loading: boolean
  reload: () => void
}) {
  return (
    <DataTable
      caption="services"
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      error={error}
      onRetry={reload}
      emptyText="No service yet"
      searchable
      pageSize={20}
      rowActions={(row) => [{ label: `restart ${row.name}`, onSelect: reload }]}
      rowLabel={(row) => row.name}
      columns={[
        { key: 'name', header: 'name', sortBy: (row) => row.name },
        {
          key: 'up',
          header: 'state',
          cell: (row) => (
            <Status signal={row.up ? 'live' : 'failed'}>{row.up ? 'up' : 'down'}</Status>
          ),
        },
        { key: 'latency', header: 'ms', align: 'end', sortBy: (row) => row.latency },
      ]}
    />
  )
}
```

When a server does the paging, give `rowCount` and `onQueryChange`.

## The frame

```tsx
import { createSidebarHandle, Sidebar, SidebarTrigger } from '@0xrnp/dotzy'
import type { ReactNode } from 'react'

const menu = createSidebarHandle()
const groups = [
  {
    items: [
      { label: 'overview', href: '/' },
      { label: 'jobs', href: '/jobs' },
    ],
  },
]

export function Frame({ children, path }: { children: ReactNode; path: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'start' }}>
      <Sidebar handle={menu} items={groups} current={path} />
      <main style={{ flex: 1, minWidth: 0, padding: 16 }}>
        <SidebarTrigger handle={menu} label="menu" />
        {children}
      </main>
    </div>
  )
}
```

On a narrow screen the side bar becomes a drawer, and `SidebarTrigger` opens it.

## Telling what happened

Wrap the page in `Toasts` once, inside `Dotzy`, and call `useToast()` below it.

```tsx
import { Button, Toasts, useToast } from '@0xrnp/dotzy'

function Restart() {
  const toast = useToast()
  return (
    <Button
      run={async () => {
        const answer = await fetch('/api/restart', { method: 'POST' })
        if (!answer.ok) throw new Error('not restarted')
        toast({ title: 'Restarted', signal: 'done' })
      }}
    >
      restart
    </Button>
  )
}

export function Page() {
  return (
    <Toasts>
      <Restart />
    </Toasts>
  )
}
```

`fetch` resolves for an error status too. Check `answer.ok` and throw, as here, so
that the button says that it failed.

Also for dashboards: `Steps`, `Pipeline`, `Trace`, `Heatmap`, `Histogram`,
`Scatter`, `Timeline`, `Kanban`, `EventCalendar`, `LogView`, `JsonView` and
`VirtualList`.
