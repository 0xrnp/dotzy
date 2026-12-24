import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { type MachineFrame, type MachineState, type MachineTransition, StateMachine } from '.'

/** Failures in a row that open the circuit. */
const LIMIT = 3

interface Breaker {
  state: 'closed' | 'open' | 'half open'
  failures: number
}
type Happening = 'success' | 'failure' | 'wait is over'

const states: MachineState[] = [{ id: 'closed' }, { id: 'open' }, { id: 'half open' }]
const transitions: MachineTransition[] = [
  { from: 'closed', to: 'closed', event: 'success' },
  { from: 'closed', to: 'closed', event: 'failure', label: `failure 1 to ${LIMIT - 1}` },
  { from: 'closed', to: 'open', event: 'failure', label: `failure ${LIMIT}` },
  { from: 'open', to: 'half open', event: 'wait is over' },
  { from: 'half open', to: 'closed', event: 'success' },
  { from: 'half open', to: 'open', event: 'failure' },
]

/** The whole circuit breaker. Everything else here only shows what it does. */
export function breaker({ state, failures }: Breaker, event: Happening): Breaker {
  if (state === 'closed') {
    if (event === 'success') return { state, failures: 0 }
    if (event === 'failure' && failures + 1 >= LIMIT) return { state: 'open', failures: 0 }
    if (event === 'failure') return { state, failures: failures + 1 }
  }
  if (state === 'open' && event === 'wait is over') return { state: 'half open', failures: 0 }
  if (state === 'half open' && event === 'success') return { state: 'closed', failures: 0 }
  if (state === 'half open' && event === 'failure') return { state: 'open', failures: 0 }
  return { state, failures }
}

const notesOf = ({ state, failures }: Breaker): Record<string, string> => ({
  closed: state === 'closed' ? `${failures} of ${LIMIT} failures` : 'calls go through',
  open: 'calls fail at once',
  'half open': 'one trial call',
})

/** Plays a list of events, with the reason for every change. */
export function breakerFrames(events: readonly Happening[]): MachineFrame[] {
  let now: Breaker = { state: 'closed', failures: 0 }
  const frames: MachineFrame[] = [
    {
      caption:
        'A circuit breaker stands in front of a service that can fail. While it is closed, calls go through.',
      state: now.state,
      notes: notesOf(now),
    },
  ]
  for (const event of events) {
    const before = now
    now = breaker(before, event)
    frames.push({ caption: why(before, now, event), state: now.state, event, notes: notesOf(now) })
  }
  return frames
}

function why(before: Breaker, now: Breaker, event: Happening): string {
  if (before.state === 'closed' && event === 'success')
    return before.failures > 0
      ? 'A call works, so the count of failures starts at 0 again.'
      : 'A call works. Nothing changes.'
  if (before.state === 'closed' && now.state === 'closed' && event === 'failure')
    return `A call fails. That is ${now.failures} in a row, and ${LIMIT} are too many.`
  if (before.state === 'closed' && now.state === 'open')
    return `Failure ${LIMIT} in a row. Open: from now on calls fail at once, and the service gets time to recover.`
  if (before.state === 'open' && now.state === 'half open')
    return 'The wait is over. One call may try whether the service is back.'
  if (before.state === 'half open' && now.state === 'open')
    return 'The trial call fails, so open again and wait once more. Only that one call reached the service.'
  if (before.state === 'half open' && now.state === 'closed')
    return 'The trial call works. Close, and let everything through.'
  return `While it is ${before.state}, "${event}" changes nothing.`
}

const story = breakerFrames([
  'success',
  'failure',
  'failure',
  'failure',
  'wait is over',
  'failure',
  'wait is over',
  'success',
])

const isHappening = (event: string): event is Happening =>
  event === 'success' || event === 'failure' || event === 'wait is over'

function StateMachineDemo() {
  const [now, setNow] = useState<Breaker>({ state: 'closed', failures: 0 })
  return (
    <div
      style={{
        display: 'grid',
        gap: 56,
        width: '100%',
        alignItems: 'start',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
      }}
    >
      <Player frames={story} label="Circuit breaker">
        <StateMachine
          label="A circuit breaker, played"
          states={states}
          transitions={transitions}
          frames={story}
        />
      </Player>
      <StateMachine
        label="A circuit breaker to try"
        states={states}
        transitions={transitions}
        state={now.state}
        notes={notesOf(now)}
        onEvent={(event) => {
          if (isHappening(event)) setNow((before) => breaker(before, event))
        }}
      />
    </div>
  )
}

export default {
  title: 'StateMachine',
  order: 117,
  wide: true,
  note: 'States and what leads from one to the next. Play a story, or let the reader fire the events.',
  code: '<StateMachine label="Breaker" states={states} transitions={transitions} />',
  Demo: StateMachineDemo,
} satisfies Demo
