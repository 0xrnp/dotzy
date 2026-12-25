# Whole pages

Each goes inside the one `<Dotwork>`. Give `main` a `maxWidth`, `margin: '0 auto'`
and some padding: the library does not lay out your page. Lay out with CSS grid or
flex, using `minmax(min(16rem, 100%), 1fr)` columns so that nothing overflows on a
phone.

## Portfolio

```tsx
import { Hero, type Project, ProjectList, SiteFooter, SiteHeader, Button } from 'dotwork'

const projects: Project[] = [{ title: 'tidewatch', summary: 'Tides offline.', tags: ['web'] }]

export function Page() {
  return (
    <>
      <SiteHeader name="Asha Rao" links={[{ label: 'work', href: '#work' }]} />
      <main id="content" style={{ maxWidth: 840, margin: '0 auto', padding: 16 }}>
        <Hero name="Asha Rao" tagline="Small tools that stay up." actions={<Button>mail</Button>} />
        <section id="work">
          <h2>Work</h2>
          <ProjectList projects={projects} />
        </section>
      </main>
      <SiteFooter links={[{ label: 'mail', href: 'mailto:asha@example.com' }]} />
    </>
  )
}
```

## Dashboard

Numbers first, then what needs attention, then the chart and the table.

```tsx
import { Callout, Chart, DataTable, Stat, Status } from 'dotwork'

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
          { key: 'id', header: 'job' },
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

With many sections add `Sidebar` (see `sidebar.md`).

## Settings

One `Form` for each thing that is saved on its own.

```tsx
import { Field, Form, SegmentedControl, Select, Switch } from 'dotwork'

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

`SegmentedControl` has no `name`: keep its value with `onValueChange` when it has
to be sent, or use `RadioGroup` with `name`.
