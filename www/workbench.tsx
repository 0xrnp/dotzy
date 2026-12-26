import type { ReactNode } from 'react'
import {
  AgentRun,
  type AgentStep,
  Button,
  Calendar,
  Chart,
  Field,
  Pipeline,
  type PipelineJob,
  Sparkline,
  Status,
  Switch,
  Table,
  type TableColumn,
} from '../src'
import { Link } from './router'

const START = Date.UTC(2027, 4, 11, 9, 30)
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const requests = Array.from({ length: 48 }, (_, i) => ({
  minute: new Date(START + i * 60_000),
  web: Math.round(610 + 80 * Math.sin(i / 8) + 26 * Math.sin(i / 2.3) + 9 * Math.sin(i * 5.1)),
  search: Math.round(
    320 + 45 * Math.sin(i / 9 + 2) + 18 * Math.sin(i / 1.9) + 7 * Math.sin(i * 4.3),
  ),
}))

const steps: readonly AgentStep[] = [
  { id: 'plan', kind: 'think', title: 'Work out where the date is made', state: 'done' },
  { id: 'search', kind: 'tool', title: 'Search for formatDate', state: 'done' },
  {
    id: 'split',
    kind: 'agent',
    title: 'Check the tests',
    state: 'done',
    children: [{ id: 'test', kind: 'tool', title: 'Run the tests for invoices', state: 'failed' }],
  },
  { id: 'fix', kind: 'tool', title: 'Write the date in the customer’s time', state: 'running' },
]

const jobs: readonly PipelineJob[] = [
  { id: 'install', label: 'install', state: 'done' },
  { id: 'types', label: 'types', needs: ['install'], state: 'done' },
  { id: 'tests', label: 'tests', needs: ['install'], state: 'running' },
  { id: 'build', label: 'build', needs: ['types', 'tests'], state: 'waiting' },
]

interface Host {
  name: string
  load: number[]
  state: 'live' | 'strained' | 'failed'
  says: string
}
const loadOf = (rise: number, seed: number) =>
  Array.from({ length: 24 }, (_, i) => 20 + rise * i + 9 * Math.sin(i * 0.9 + seed))
const hosts: readonly Host[] = [
  { name: 'checkout', load: loadOf(0, 1), state: 'live', says: 'steady' },
  { name: 'search', load: loadOf(2.2, 3), state: 'strained', says: 'rising' },
  { name: 'invoices', load: loadOf(-0.3, 2), state: 'live', says: 'steady' },
  { name: 'images', load: loadOf(0.5, 4), state: 'live', says: 'steady' },
  { name: 'orders', load: loadOf(0.4, 5).slice(0, 15), state: 'failed', says: 'gone' },
]
const columns: readonly TableColumn<Host>[] = [
  { key: 'name', header: 'Host' },
  {
    key: 'load',
    header: 'Load',
    cell: ({ name, load, state, says }) => (
      <Sparkline values={load} signal={state} label={`Load of ${name}, ${says}`} />
    ),
  },
  {
    key: 'state',
    header: 'State',
    cell: ({ state, says }) => <Status signal={state}>{says}</Status>,
  },
]

/** One piece on the bench. Its name leads to where it is explained. */
function Piece({
  slug,
  title,
  wide = false,
  children,
}: {
  slug: string
  title: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <section className="www-piece" data-wide={wide || undefined}>
      <h3>
        <Link href={`/components/${slug}`} className="www-link">
          {title}
        </Link>
      </h3>
      {children}
    </section>
  )
}

/** Small and real: each of these works, and is what the page of its name explains. */
export const Workbench = () => (
  <div className="www-bench">
    <Piece slug="chart" title="Chart" wide>
      <Chart
        label="Requests a minute"
        data={requests}
        x="minute"
        series={[
          { key: 'web', label: 'web', signal: 'live' },
          { key: 'search', label: 'search' },
        ]}
        height={220}
      />
    </Piece>
    <Piece slug="field" title="Forms">
      <Field label="Work email" type="email" defaultValue="asha@lantern.example" />
      <Switch defaultChecked>Tell me when a build fails</Switch>
      <Button run={() => wait(1600)} busyLabel="Sending" doneLabel="Invite sent">
        Send invite
      </Button>
    </Piece>
    <Piece slug="agent-run" title="AgentRun">
      <AgentRun label="Fix the day shown on invoices" steps={steps} />
    </Piece>
    <Piece slug="pipeline" title="Pipeline" wide>
      <Pipeline label="Release of the shop" jobs={jobs} />
    </Piece>
    <Piece slug="table" title="Table" wide>
      <Table
        caption="Load in the last hour"
        columns={columns}
        rows={hosts}
        rowKey={({ name }) => name}
      />
    </Piece>
    <Piece slug="calendar" title="Calendar">
      <Calendar label="Day of the launch" defaultValue={new Date(2027, 4, 18)} />
    </Piece>
  </div>
)
