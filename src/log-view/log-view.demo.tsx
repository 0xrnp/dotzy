import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type LogLine, LogView } from '.'

const said: Omit<LogLine, 'id' | 'time'>[] = [
  { level: 'info', text: 'ferry left the quay', fields: { boat: 'Heron', passengers: 41 } },
  { level: 'debug', text: 'tide read from the pole' },
  { level: 'info', text: 'ticket sold', fields: { from: 'Lower Quay', to: 'Skerry', price: 4.5 } },
  { level: 'trace', text: 'gull on the antenna, reading repeated' },
  {
    level: 'warn',
    text: 'fuel is low',
    fields: { boat: 'Old Tom', litres: 38, 'last filled': { by: 'Ines', at: 'Skerry' } },
  },
  { level: 'info', text: 'ferry reached Skerry', fields: { boat: 'Heron', late: '3 min' } },
  { level: 'debug', text: 'lamp test, all four answered' },
  {
    level: 'error',
    text: 'the bell does not answer. It was asked three times, and the fog is coming in from the north, so someone has to row over and ring it by hand',
    fields: { bell: 'north rock', tries: 3, reason: 'no answer in 2,000 ms' },
  },
]
const start = Date.UTC(2026, 9, 14, 5)
/** Mixed, but the same on every visit. */
const line = (id: number): LogLine[] => {
  const at = ((id * 7919) % 101) % said.length
  return said.slice(at, at + 1).map((one) => ({ ...one, id, time: start + id * 1370 }))
}
const many = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => line(from + i)).flat()

function LogViewDemo() {
  const [lines, setLines] = useState(() => many(0, 10_000))
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setLines((now) => [...now, ...line(now.length)]), 700)
    return () => clearInterval(timer)
  }, [running])
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <LogView label="harbour log" lines={lines} />
      <div style={{ marginTop: 12 }}>
        <Button variant="quiet" onClick={() => setRunning((now) => !now)}>
          {running ? 'stop the log' : 'let it run'}
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'LogView',
  order: 104.1,
  wide: true,
  note: 'It stays at the newest line until you scroll away. Switch levels on and off, find a word also in folded fields, and open a line to read them.',
  code: '<LogView label="harbour log" lines={lines} />',
  Demo: LogViewDemo,
} satisfies Demo
