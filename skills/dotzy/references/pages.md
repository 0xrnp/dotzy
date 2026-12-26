# Whole pages

Each goes inside the one `<Dotzy>`. The library does not lay out your page:
`SiteHeader`, `SiteFooter` and `Sidebar` run to the edge of what holds them, so
put the whole page in a column with a `maxWidth` and padding. Lay out with CSS grid or
flex, using `minmax(min(16rem, 100%), 1fr)` columns so that nothing overflows on a
phone.

## Portfolio

```tsx
import { Hero, type Project, ProjectList, SiteFooter, SiteHeader, Button } from '@0xrnp/dotzy'

const projects: Project[] = [{ title: 'tidewatch', summary: 'Tides offline.', tags: ['web'] }]

export function Page() {
  return (
    <div style={{ maxWidth: 840, margin: '0 auto', padding: '0 16px' }}>
      <SiteHeader name="Asha Rao" links={[{ label: 'work', href: '#work' }]} />
      <main id="content">
        <Hero name="Asha Rao" tagline="Small tools that stay up." actions={<Button>mail</Button>} />
        <section id="work">
          <h2>Work</h2>
          <ProjectList projects={projects} />
        </section>
      </main>
      <SiteFooter links={[{ label: 'mail', href: 'mailto:asha@example.com' }]} />
    </div>
  )
}
```

## Dashboard

Numbers first, then what needs attention, then the chart and the table.

```tsx
import { Callout, Chart, DataTable, Stat, Status } from '@0xrnp/dotzy'

const days = [
  { day: 'Mon', orders: 120 },
  { day: 'Tue', orders: 180 },
]
const jobs = [{ id: 'mail', ok: false }]

export function Page() {
  return (
    <main style={{ maxWidth: 1100, margin: '0 auto', padding: 16, display: 'grid', gap: 32 }}>
      <h1>Shop</h1>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32 }}>
        <Stat label="orders today" value={180} />
        <Stat
          label="revenue"
          value={94000}
          format={{ style: 'currency', currency: 'INR', maximumFractionDigits: 0 }}
        />
      </div>
      <Callout title="Mail is not going out" signal="failed">
        Receipts wait in the queue.
      </Callout>
      <Chart label="orders" data={days} x="day" series={[{ key: 'orders', label: 'orders' }]} />
      <DataTable
        caption="jobs"
        rows={jobs}
        rowKey={(job) => job.id}
        columns={[
          { key: 'id', header: 'job', sortBy: (job) => job.id },
          {
            key: 'ok',
            header: 'state',
            cell: (job) => (
              <Status signal={job.ok ? 'live' : 'failed'}>{job.ok ? 'runs' : 'stopped'}</Status>
            ),
          },
        ]}
      />
    </main>
  )
}
```

With many sections add `Sidebar` (see `sidebar.md`): put it and `main` in a flex
row with padding, give `main` `flex: 1` and `minWidth: 0`, and put
`SidebarTrigger` in a `div` of its own so that a grid does not stretch it. Keep
tables to two or three short columns, or look at them on a phone.

## Settings

One `Form` for each thing that is saved on its own.

```tsx
import { Field, Form, SegmentedControl, Select, Switch } from '@0xrnp/dotzy'

const zones = [{ value: 'Asia/Kolkata', label: 'India' }]

export function Page({ save }: { save: (values: FormData) => Promise<void> }) {
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: 16 }}>
      <h1>Settings</h1>
      <Form onSubmit={save} submitLabel="save" busyLabel="saving" doneLabel="saved">
        <Field label="name" name="name" defaultValue="Asha" required />
        <Select label="time zone" name="zone" options={zones} defaultValue="Asia/Kolkata" />
        <SegmentedControl
          label="week starts"
          name="week"
          options={[
            { value: 'mon', label: 'Monday' },
            { value: 'sun', label: 'Sunday' },
          ]}
          defaultValue="mon"
        />
        <Switch name="digest" defaultChecked>
          weekly summary by mail
        </Switch>
      </Form>
    </main>
  )
}
```

## Article

A post with contents, code, side notes and a quiz is in the blog guide:
`node_modules/@0xrnp/dotzy/dist/docs/guides/blog.md`, or
`https://dotzy.0xrnp.in/docs/guides/blog.md`.
