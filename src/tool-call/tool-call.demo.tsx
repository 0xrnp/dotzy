import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Terminal } from '../terminal'
import { ToolCall, type ToolCallDecision, type ToolCallState } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const invoices = Array.from({ length: 48 }, (_, i) => ({
  id: 4100 + i,
  customer: ['Rana Bakery', 'Olmo and Daughters', 'North Pier Books'][i % 3],
  day: `2026-03-${String((i % 28) + 1).padStart(2, '0')}`,
  paid: i % 4 !== 0,
}))

function ToolCallDemo() {
  const [state, setState] = useState<ToolCallState>('approval')
  const [tries, setTries] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const decide = async (decision: ToolCallDecision) => {
    await wait(700)
    setTries(tries + 1)
    if (tries === 0) throw new Error('The connection was lost')
    setState(decision === 'approve' ? 'running' : 'refused')
    if (decision === 'approve') timer.current = setTimeout(() => setState('done'), 3000)
  }

  return (
    <div style={{ display: 'grid', gap: 4, width: '100%', minWidth: 0 }}>
      <ToolCall
        name="read_file"
        summary="src/invoices/date.ts"
        state="done"
        duration={400}
        input={{ path: 'src/invoices/date.ts' }}
        output={'export const formatDay = (day: string) =>\n  new Date(day).toLocaleDateString()\n'}
      />
      <ToolCall
        name="list_invoices"
        summary="March 2026"
        state="done"
        duration={1830}
        defaultOpen
        input={{ from: '2026-03-01', to: '2026-03-31', limit: 50 }}
        output={invoices}
      />
      <ToolCall
        name="run_command"
        summary="pnpm test invoices"
        state="failed"
        duration={5200}
        error="The command ended with code 1"
        output={
          <Terminal
            label="pnpm test invoices"
            state="failed"
            text={
              '\u001b[31mFAIL\u001b[0m src/invoices/date.test.ts\n  expected 1 March, got 28 February'
            }
          />
        }
      />
      <ToolCall
        name="update_invoices"
        summary="48 invoices"
        state={state}
        input={{ change: 'day', where: { month: '2026-03' }, dryRun: false }}
        output={state === 'done' ? { changed: 48, failed: 0 } : undefined}
        reason="This writes to the live database. It cannot be undone."
        onDecision={decide}
        onDecisionError={() => {}}
      />
      <div style={{ marginTop: 12 }}>
        <Button
          variant="quiet"
          onClick={() => {
            clearTimeout(timer.current)
            setTries(0)
            setState('approval')
          }}
        >
          ask me again
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'ToolCall',
  order: 105.1,
  wide: true,
  note: 'What a model did with a tool. It asks before it does something, and waits for the answer.',
  code: '<ToolCall name="read_file" state="done" input={input} output={output} />',
  Demo: ToolCallDemo,
} satisfies Demo
