import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button, type ButtonTask } from '../button'
import { Terminal, type TerminalState } from '../terminal'
import { Pipeline, type PipelineJob } from '.'

interface Plan extends Pick<PipelineJob, 'id' | 'label' | 'needs'> {
  /** Seconds. */
  takes: number
  log: readonly string[]
}

const release: readonly Plan[] = [
  { id: 'install', label: 'install', takes: 1.6, log: ['312 packages from the cache'] },
  { id: 'lint', label: 'lint', needs: ['install'], takes: 1.4, log: ['Checked 214 files'] },
  { id: 'types', label: 'types', needs: ['install'], takes: 2.6, log: ['No errors'] },
  {
    id: 'unit',
    label: 'unit tests',
    needs: ['install'],
    takes: 3.4,
    log: ['cart 48 passed', 'orders 131 passed', 'search 67 passed'],
  },
  { id: 'build', label: 'build', needs: ['install'], takes: 2.2, log: ['412 kB in 38 files'] },
  {
    id: 'browser',
    label: 'browser tests',
    needs: ['build'],
    takes: 3.2,
    log: ['checkout on a phone passed', 'checkout with a keyboard passed'],
  },
  {
    id: 'image',
    label: 'push image',
    needs: ['build', 'unit'],
    takes: 1.8,
    log: ['Pushed shop:412'],
  },
  {
    id: 'staging',
    label: 'staging',
    needs: ['lint', 'types', 'browser', 'image'],
    takes: 2.4,
    log: ['3 of 3 copies are healthy'],
  },
  {
    id: 'production',
    label: 'production',
    needs: ['staging'],
    takes: 2.8,
    log: ['10 of 10 copies are healthy'],
  },
]

type Jobs = readonly PipelineJob[]
const waiting: Jobs = release.map(({ id, label, needs }) => ({
  id,
  label,
  needs,
  state: 'waiting',
}))

/** The run before this one, as it was stored. */
function finished(plans: readonly Plan[], startedAt: number): Jobs {
  const ends = new Map<string, number>()
  return plans.map(({ id, label, needs = [], takes }) => {
    const start = Math.max(startedAt, ...needs.map((need) => ends.get(need) ?? 0))
    // The real thing took longer than the one you can start here.
    const end = start + takes * 14_300
    ends.set(id, end)
    return { id, label, needs, state: 'done', startedAt: start, endedAt: end }
  })
}
const earlier = finished(release, Date.UTC(2026, 10, 2, 9, 30))

const nightly: Jobs = [
  { id: 'data', label: 'copy test data', state: 'done', startedAt: 0, endedAt: 48_000 },
  {
    id: 'pg17',
    label: 'integration tests, database 17',
    needs: ['data'],
    state: 'done',
    startedAt: 48_000,
    endedAt: 412_000,
  },
  {
    id: 'pg18',
    label: 'integration tests, database 18',
    needs: ['data'],
    state: 'failed',
    startedAt: 48_000,
    endedAt: 131_000,
    note: '3 of 188 failed, the first in orders.refund',
  },
  { id: 'report', label: 'publish report', needs: ['pg17', 'pg18'], state: 'skipped' },
  { id: 'clean', label: 'remove test data', needs: ['report'], state: 'skipped' },
]

const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

const TERMINAL: Partial<Record<PipelineJob['state'], TerminalState>> = {
  running: 'running',
  done: 'done',
  failed: 'failed',
  skipped: 'stopped',
}

function logOf({ id, state, note }: PipelineJob): string[] {
  if (state === 'waiting') return ['Waits for the jobs before it']
  if (state === 'skipped') return ['Never started, because a job before it failed']
  if (state === 'running') return ['Working']
  return note ? [note] : [...(release.find((plan) => plan.id === id)?.log ?? [])]
}

function PipelineDemo() {
  const [jobs, setJobs] = useState(earlier)
  const [open, setOpen] = useState('production')
  const [running, setRunning] = useState(false)
  const shown = jobs.find(({ id }) => id === open)

  const start = (failing?: string) => async (task: ButtonTask) => {
    const change = (id: string, patch: Partial<PipelineJob>) =>
      setJobs((all) => all.map((job) => (job.id === id ? { ...job, ...patch } : job)))
    setRunning(true)
    setJobs(waiting)
    const passed = new Map<string, Promise<boolean>>()
    for (const { id, needs = [], takes } of release) {
      const run = async () => {
        const before = await Promise.all(needs.map((need) => passed.get(need)))
        if (task.signal.aborted) return false
        if (before.includes(false)) {
          change(id, { state: 'skipped' })
          return false
        }
        change(id, { state: 'running', startedAt: Date.now() })
        await pause(takes)
        const ok = id !== failing
        change(id, {
          state: ok ? 'done' : 'failed',
          endedAt: Date.now(),
          ...(ok ? {} : { note: '2 of 246 failed' }),
        })
        return ok
      }
      passed.set(id, run())
    }
    await Promise.all(passed.values())
    setRunning(false)
  }

  return (
    <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: 28 }}>
      <Pipeline
        label="Release of the shop"
        color="good"
        jobs={jobs}
        selected={open}
        onJobPress={setOpen}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 32px' }}>
        <Button run={start()} disabled={running} busyLabel="releasing" doneLabel="released">
          release again
        </Button>
        <Button
          variant="quiet"
          run={start('unit')}
          disabled={running}
          busyLabel="releasing"
          doneLabel="stopped at the tests"
        >
          release with a broken test
        </Button>
      </div>
      {shown ? (
        <Terminal
          label={shown.label}
          state={TERMINAL[shown.state]}
          lines={logOf(shown)}
          style={{ maxWidth: 560 }}
        />
      ) : null}
      <Pipeline label="Nightly tests" color="good" jobs={nightly} />
    </div>
  )
}

export default {
  title: 'Pipeline',
  order: 41.1,
  wide: true,
  note: 'A build or a release. Say what each job needs, and it draws the way through. What runs flows, a failure breaks its wires, and a run that has passed flows from end to end, here in green.',
  code: "<Pipeline label=\"release\" color=\"good\" jobs={[{ id: 'build', label: 'build', state: 'done' }, { id: 'deploy', label: 'deploy', needs: ['build'], state: 'running' }]} />",
  Demo: PipelineDemo,
} satisfies Demo
