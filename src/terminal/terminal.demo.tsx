import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Terminal, type TerminalState } from '.'

const E = '\u001b['
const line = (n: number) => {
  if (n % 23 === 9) return `${E}33mwarning${E}0m unused export in src/part-${n}.ts`
  if (n % 23 === 17) return `${E}43;30m SLOW ${E}0m src/part-${n}.test.ts ${E}2m(${n * 9} ms)${E}0m`
  return `${E}32m✓${E}0m ${E}1msrc/part-${n}.test.ts${E}0m ${E}2m(${(n % 7) + 3} tests)${E}0m`
}
const failure = [
  '',
  `${E}41;30m FAIL ${E}0m ${E}1msrc/invoices/date.test.ts${E}0m`,
  `  ${E}31m✕ dates an invoice in the customer’s time zone${E}0m`,
  `    ${E}90mexpected${E}0m ${E}4m2026-03-01${E}0m, ${E}90mgot${E}0m ${E}9m2026-02-28${E}0m`,
]

function TerminalDemo() {
  const [lines, setLines] = useState<string[]>([])
  const [state, setState] = useState<TerminalState>('running')
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)

  const run = (count: number, every: number, atOnce: number) => {
    clearInterval(timer.current)
    setState('running')
    setLines([`${E}1m$ pnpm test${E}0m`, ''])
    let n = 0
    timer.current = setInterval(() => {
      const next = Array.from({ length: atOnce }, () => line(n++))
      setLines((all) => [...all, ...next])
      if (n < count) return
      clearInterval(timer.current)
      setLines((all) => [...all, ...failure])
      setState('failed')
    }, every)
  }
  const latest = useRef(run)
  useEffect(() => {
    latest.current(60, 90, 1)
    return () => clearInterval(timer.current)
  }, [])

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <Terminal label="pnpm test" lines={lines} state={state} style={{ height: 340 }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 24px', marginTop: 20 }}>
        <Button onClick={() => run(60, 90, 1)}>run it again</Button>
        <Button variant="quiet" onClick={() => run(5000, 16, 20)}>
          run 5,000 tests
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            clearInterval(timer.current)
            setState('stopped')
          }}
        >
          stop
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'Terminal',
  order: 103,
  wide: true,
  note: 'Output from a program, with its colours in yours. It shows, and cannot be typed in.',
  code: '<Terminal label="pnpm test" lines={lines} state="running" />',
  Demo: TerminalDemo,
} satisfies Demo
