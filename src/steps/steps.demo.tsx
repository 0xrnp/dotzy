import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button, type ButtonTask } from '../button'
import { Sentence } from '../sentence'
import { type Step, Steps } from '.'

const names = ['commit', 'build', 'unit tests', 'push image', 'deploy', 'live']
const waiting: Step[] = names.map((name) => ({ id: name, label: name, state: 'waiting' }))

function StepsDemo() {
  const [items, setItems] = useState(waiting)
  const [said, setSaid] = useState('version 42 is ready to release.')
  const [running, setRunning] = useState(false)

  const release = (failAt?: string) => async (task: ButtonTask) => {
    let steps = waiting
    const mark = (id: string, patch: Partial<Step>) => {
      steps = steps.map((step) => (step.id === id ? { ...step, ...patch } : step))
      setItems(steps)
    }
    setRunning(true)
    setItems(steps)
    setSaid('releasing version 42.')
    for (const name of names) {
      mark(name, { state: 'running' })
      await new Promise((resolve) => setTimeout(resolve, 900))
      if (task.signal.aborted) return
      if (name === failAt) {
        mark(name, { state: 'failed', note: '2 of 214 failed' })
        for (const later of names.slice(names.indexOf(name) + 1)) {
          mark(later, { state: 'skipped' })
        }
        setSaid(`${name} failed, so version 42 was not released.`)
        break
      }
      mark(name, { state: 'done' })
      if (name === names.at(-1)) setSaid('version 42 is live.')
    }
    setRunning(false)
  }

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <Sentence style={{ marginBottom: 20 }}>{said}</Sentence>
      <Steps label="release of version 42" items={items} color="good" />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginTop: 16 }}>
        <Button run={release()} disabled={running} busyLabel="releasing" doneLabel="release again">
          release
        </Button>
        <Button
          variant="quiet"
          run={release('unit tests')}
          disabled={running}
          busyLabel="releasing"
          doneLabel="fail again"
        >
          release, failing at tests
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'Steps',
  order: 33,
  wide: true,
  note: 'The wire after a step shows what passed on. It turns vertical when there is no room. Green, because it has a color of its own.',
  code: "<Steps label=\"release\" color=\"good\" items={[{ id: 'build', label: 'build', state: 'running' }]} />",
  Demo: StepsDemo,
} satisfies Demo
