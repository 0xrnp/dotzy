import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { PlanList, type PlanStep } from '.'

const start: PlanStep[] = [
  { id: 'find', title: 'Find where the day is written', state: 'done', note: 'In two places' },
  { id: 'test', title: 'Write a test that fails in Lima', state: 'running' },
  {
    id: 'fix',
    title: 'Keep the day as text, from the form to the page',
    state: 'waiting',
    change: 'changed',
    was: 'Move the time to noon',
  },
  { id: 'pdf', title: 'Do the same in the PDF', state: 'waiting', change: 'added' },
  {
    id: 'zone',
    title: 'Ask everyone for their time zone',
    state: 'dropped',
    note: 'Not needed when a day is only a day',
  },
  { id: 'run', title: 'Run all tests', state: 'waiting' },
]

/** The step that runs is done, and the next one begins. */
function onward(steps: readonly PlanStep[]): PlanStep[] {
  const next = steps.find((step) => step.state === 'waiting')
  return steps.map((step) =>
    step.state === 'running'
      ? { ...step, state: 'done' }
      : step === next
        ? { ...step, state: 'running' }
        : step,
  )
}

function PlanListDemo() {
  const [steps, setSteps] = useState(start)
  const [going, setGoing] = useState(false)
  useEffect(() => {
    if (!going) return
    const timer = setInterval(() => setSteps(onward), 2200)
    return () => clearInterval(timer)
  }, [going])

  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <PlanList label="Fix the day on invoices" steps={steps} onChange={setSteps} />
      <div style={{ display: 'flex', gap: 24 }}>
        <Button variant="quiet" onClick={() => setGoing(!going)}>
          {going ? 'wait' : 'let it work'}
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setGoing(false)
            setSteps(start)
          }}
        >
          start over
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'PlanList',
  order: 105.5,
  wide: true,
  note: 'What an agent is going to do. Change what has not begun: rename, move, drop or add.',
  code: '<PlanList label="Fix the day on invoices" steps={steps} onChange={setSteps} />',
  Demo: PlanListDemo,
} satisfies Demo
