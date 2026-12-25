import type { Demo } from '../../site/demo'
import { CodeBlock } from '../code-block'
import { Player } from '../player'
import { type EventLoopFrame, EventLoopView } from '.'

export const code = `console.log('start')
setTimeout(() => console.log('timer'), 0)
Promise.resolve()
  .then(() => console.log('then 1'))
  .then(() => console.log('then 2'))
console.log('end')`

interface Line extends EventLoopFrame {
  /** The line that runs, counted from 1. Null while no line does. */
  line: number | null
}

/** Why a timer of 0 milliseconds comes last. */
export const frames: Line[] = [
  {
    line: 1,
    caption:
      'The script itself is the first task. It runs from top to bottom, and nothing else can run before it is done.',
    stack: ['script'],
    output: ['start'],
  },
  {
    line: 2,
    caption:
      '`setTimeout` hands the callback over and returns at once. The browser counts the time, not your code.',
    stack: ['script'],
    waiting: ['timer'],
    output: ['start'],
  },
  {
    line: 4,
    caption:
      'This promise is resolved already, so the callback of the first `then` can run soon. It goes in the queue for microtasks.',
    stack: ['script'],
    microtasks: ['then 1'],
    waiting: ['timer'],
    output: ['start'],
  },
  {
    line: 6,
    caption:
      'In the meantime the timer has run out, and its callback goes in the queue for tasks. It does not interrupt the script.',
    stack: ['script'],
    microtasks: ['then 1'],
    tasks: ['timer'],
    output: ['start', 'end'],
  },
  {
    line: 4,
    caption:
      'The script is done and the stack is empty. Now the loop looks at the microtasks first, always. So `then 1` runs.',
    stack: ['then 1'],
    tasks: ['timer'],
    output: ['start', 'end', 'then 1'],
  },
  {
    line: 5,
    caption:
      '`then 1` has returned. That resolves the next promise, and its callback goes in the queue.',
    stack: [],
    microtasks: ['then 2'],
    tasks: ['timer'],
    output: ['start', 'end', 'then 1'],
  },
  {
    line: 5,
    caption:
      'The loop takes no task before all microtasks are done, also the new ones. So `then 2` runs, although the timer was there first.',
    stack: ['then 2'],
    tasks: ['timer'],
    output: ['start', 'end', 'then 1', 'then 2'],
  },
  {
    line: 2,
    caption: 'No microtasks are left. Now it is the turn of one task: the timer.',
    stack: ['timer'],
    output: ['start', 'end', 'then 1', 'then 2', 'timer'],
  },
  {
    line: null,
    caption:
      'Everything is empty, and the loop waits. A timer of 0 does not mean now: it means after this script, and after all microtasks.',
    stack: [],
    output: ['start', 'end', 'then 1', 'then 2', 'timer'],
  },
]

function EventLoopViewDemo() {
  return (
    <Player label="What a script prints, and when" frames={frames} style={{ width: '100%' }}>
      {(step) => {
        const line = frames[step]?.line
        return (
          <div
            style={{
              display: 'grid',
              gap: 32,
              alignItems: 'start',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
            }}
          >
            <CodeBlock code={code} language="js" lineNumbers highlightLines={line ? [line] : []} />
            <EventLoopView label="Event loop" frames={frames} />
          </div>
        )
      }}
    </Player>
  )
}

export default {
  title: 'EventLoopView',
  order: 116.5,
  wide: true,
  note: 'The call stack, tasks, microtasks and what waits elsewhere. Callbacks run along the wires, so the order in which things run can be seen.',
  code: `<EventLoopView
  label="Event loop"
  frames={[
    { caption: 'The timer counts elsewhere.', stack: ['script'], waiting: ['timer'] },
    { caption: 'Its callback has to wait.', stack: ['script'], tasks: ['timer'] },
    { caption: 'The script is done, so it can run.', stack: ['timer'] },
  ]}
/>`,
  Demo: EventLoopViewDemo,
} satisfies Demo
