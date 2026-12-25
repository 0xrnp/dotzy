import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Thinking } from '.'

const thought = `The invoice shows the day before the one that was chosen. That smells like a time zone.

The form sends 2026-03-01 without a time. The server reads it as midnight in UTC. The page writes it in the time of the visitor, and in Lima that is still the evening of 28 February.

I could move the time to noon. That hides it for most people, but not for all of them, and the next one who reads the code would not know why.

A day is not a moment. It should stay a day: keep the text as it came, and write it without a time zone. Two places write it, the page and the PDF. I will check that both use formatDay.`

function ThinkingDemo() {
  const [length, setLength] = useState(0)
  const [run, setRun] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new run starts it again
  useEffect(() => {
    setLength(0)
    timer.current = setInterval(() => setLength((n) => n + 3), 30)
    return () => clearInterval(timer.current)
  }, [run])
  const over = length >= thought.length
  useEffect(() => {
    if (over) clearInterval(timer.current)
  }, [over])

  return (
    <div style={{ display: 'grid', gap: 4, width: '100%', minWidth: 0 }}>
      <Thinking key={run} text={thought.slice(0, length)} state={over ? 'done' : 'thinking'} />
      <Thinking text={thought} duration={12_400} />
      <Thinking duration={3100} labels={{ done: 'Thought, and kept it to itself' }} />
      <Thinking text="The invoice shows the day before" duration={900} state="stopped" />
      <div style={{ marginTop: 12 }}>
        <Button variant="quiet" onClick={() => setRun(run + 1)}>
          think again
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'Thinking',
  order: 105,
  wide: true,
  note: 'Open while the model thinks, one line after that. It stays open if you are reading.',
  code: "<Thinking text={thought} state={over ? 'done' : 'thinking'} />",
  Demo: ThinkingDemo,
} satisfies Demo
