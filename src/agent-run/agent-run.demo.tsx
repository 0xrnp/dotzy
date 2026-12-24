import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Terminal } from '../terminal'
import { type AgentDecision, AgentRun, type AgentStep } from '.'

const failedTests = [
  '\u001b[1m$ pnpm test invoices\u001b[0m',
  '',
  '\u001b[41;30m FAIL \u001b[0m src/invoices/date.test.ts',
  '  \u001b[31m✕ connect to the test database\u001b[0m \u001b[2m(5002 ms)\u001b[0m',
  '',
  '\u001b[31mError: nothing is listening on port 5433\u001b[0m',
]
const passedTests = [
  '\u001b[1m$ pnpm test invoices\u001b[0m',
  '',
  '\u001b[42;30m PASS \u001b[0m src/invoices/total.test.ts \u001b[2m(12 tests)\u001b[0m',
  '\u001b[41;30m FAIL \u001b[0m src/invoices/date.test.ts \u001b[2m(2 of 14 tests)\u001b[0m',
  '  \u001b[31m✕ dates an invoice in the customer’s time zone\u001b[0m',
  '  \u001b[31m✕ keeps the date when the month ends overnight\u001b[0m',
]

type Change = Partial<AgentStep>

function edit(steps: readonly AgentStep[], id: string, change: (step: AgentStep) => AgentStep) {
  return steps.map((step): AgentStep => {
    if (step.id === id) return change(step)
    return step.children ? { ...step, children: edit(step.children, id, change) } : step
  })
}

/** Plays a made-up run. A real one would come from whatever SDK the app uses. */
function useMadeUpRun() {
  const [steps, setSteps] = useState<readonly AgentStep[]>([])
  const playing = useRef<AbortController | null>(null)
  const answer = useRef<(decision: AgentDecision) => void>(() => {})

  const play = async () => {
    playing.current?.abort()
    const controller = new AbortController()
    playing.current = controller
    setSteps([])

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(() => {
          // A run that was replaced waits for ever, so nothing after this happens.
          if (!controller.signal.aborted) resolve()
        }, ms)
      })
    const begin = (step: Omit<AgentStep, 'state'>, under?: string) => {
      const added: AgentStep = { ...step, state: 'running', startedAt: Date.now() }
      setSteps((all) =>
        under
          ? edit(all, under, (parent) => ({
              ...parent,
              children: [...(parent.children ?? []), added],
            }))
          : [...all, added],
      )
    }
    const end = (id: string, change: Change = {}) =>
      setSteps((all) =>
        edit(all, id, (step) => ({ ...step, state: 'done', endedAt: Date.now(), ...change })),
      )
    const does = async (
      ms: number,
      step: Omit<AgentStep, 'state'>,
      under?: string,
      change?: Change,
    ) => {
      begin(step, under)
      await wait(ms)
      end(step.id, change)
    }

    await does(1600, { id: 'plan', kind: 'think', title: 'Work out where the date is made' }, '', {
      detail:
        'Invoices show the day before for customers east of the server.\nThat points to a date made in server time and then cut to a day.',
    })
    await does(900, { id: 'search', kind: 'tool', title: 'Search for formatDate' }, '', {
      detail: '6 matches in 4 files',
    })
    await does(700, {
      id: 'split',
      kind: 'message',
      title: 'I will read the code and check the tests at the same time.',
    })

    const code = async () => {
      begin({ id: 'code', kind: 'agent', title: 'Read the date code' })
      await does(1500, { id: 'c1', kind: 'tool', title: 'Read src/invoices/date.ts' }, 'code', {
        detail: 'export const dayOf = (at: Date) => at.toISOString().slice(0, 10)',
      })
      await does(1900, { id: 'c2', kind: 'tool', title: 'Read src/invoices/pdf.tsx' }, 'code')
      await does(2600, { id: 'c3', kind: 'think', title: 'Follow the date to the page' }, 'code')
      await does(800, { id: 'c4', kind: 'message', title: 'dayOf uses server time' }, 'code')
      end('code')
    }
    const tests = async () => {
      await wait(250)
      begin({ id: 'tests', kind: 'agent', title: 'Check the tests' })
      await does(2400, { id: 't1', kind: 'tool', title: 'Run pnpm test invoices' }, 'tests', {
        state: 'failed',
        detail: <Terminal label="pnpm test invoices" lines={failedTests} state="failed" />,
      })
      await does(1300, { id: 't2', kind: 'tool', title: 'Start the test database' }, 'tests')
      await does(2600, { id: 't3', kind: 'tool', title: 'Run pnpm test invoices again' }, 'tests', {
        detail: <Terminal label="pnpm test invoices" lines={passedTests} state="done" />,
      })
      await does(700, { id: 't4', kind: 'message', title: 'Two tests cover the bug' }, 'tests')
      end('tests')
    }
    await Promise.all([code(), tests()])

    await does(1500, { id: 'fix', kind: 'tool', title: 'Edit src/invoices/date.ts' }, '', {
      detail: '- at.toISOString().slice(0, 10)\n+ dayIn(at, customer.timeZone)',
    })
    await does(2200, { id: 'check', kind: 'tool', title: 'Run every test' }, '', {
      detail: '214 passed',
    })
    begin({
      id: 'push',
      kind: 'approval',
      title: 'Push the fix to the shared repository?',
      detail: 'git push origin fix/invoice-day\n2 files changed, 9 lines added, 3 removed',
    })
    const decision = await new Promise<AgentDecision>((resolve) => {
      answer.current = resolve
    })
    await wait(500)
    end('push', { state: decision === 'approve' ? 'done' : 'stopped' })
    if (decision === 'approve') {
      await does(1400, { id: 'pushed', kind: 'tool', title: 'git push origin fix/invoice-day' })
    }
    await does(900, {
      id: 'end',
      kind: 'message',
      title:
        decision === 'approve'
          ? 'Fixed. Invoices now show the day it is where the customer is.'
          : 'The fix is ready on your machine. Nothing was pushed.',
    })
  }

  const latest = useRef(play)
  latest.current = play
  useEffect(() => {
    void latest.current()
    return () => playing.current?.abort()
  }, [])

  /** Goes on from steps made beforehand, with one new step every so often. */
  const goOn = async (made: readonly AgentStep[]) => {
    playing.current?.abort()
    const controller = new AbortController()
    playing.current = controller
    setSteps(made)
    for (let n = made.length; ; n++) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      if (controller.signal.aborted) return
      const now = Date.now()
      setSteps((all) => [
        ...all.slice(0, -1),
        ...all.slice(-1).map((step): AgentStep => ({ ...step, state: 'done', endedAt: now })),
        { ...part(n), state: 'running', startedAt: now },
      ])
    }
  }

  return { steps, play, goOn, decide: (decision: AgentDecision) => answer.current(decision) }
}

const kinds = ['think', 'tool', 'tool', 'tool', 'message'] as const
const part = (n: number) => ({
  id: `part ${n}`,
  kind: kinds[n % 5] ?? 'tool',
  title: `Go through part ${n + 1} of the archive`,
})

/** A run that is still going after an hour. */
function longRun(count: number): AgentStep[] {
  const now = Date.now()
  return Array.from({ length: count }, (_, n): AgentStep => {
    const startedAt = now - (count - n) * 12000
    if (n === count - 1) return { ...part(n), state: 'running', startedAt }
    const failed = n % 37 === 20
    return {
      ...part(n),
      state: failed ? 'failed' : 'done',
      startedAt,
      endedAt: startedAt + 11000,
      detail: failed ? 'The file was locked. Tried again in the next step.' : undefined,
    }
  })
}

function AgentRunDemo() {
  const { steps, play, goOn, decide } = useMadeUpRun()
  const [round, setRound] = useState(0)
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <AgentRun
        key={round}
        label="Fix the day shown on invoices"
        steps={steps}
        onDecision={(_, decision) => decide(decision)}
        style={{ height: 480 }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 24px', marginTop: 20 }}>
        <Button
          onClick={() => {
            setRound((n) => n + 1)
            void play()
          }}
        >
          play it again
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setRound((n) => n + 1)
            void goOn(longRun(300))
          }}
        >
          show 300 steps
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'AgentRun',
  order: 102,
  wide: true,
  note: 'Watch an agent work. Helpers branch off on wires of their own and join again, and finished parts fold away.',
  code: '<AgentRun label="Fix the day shown on invoices" steps={steps} onDecision={decide} />',
  Demo: AgentRunDemo,
} satisfies Demo
