import { createElement, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Field } from '../field'
import { scene } from '../gallery/scene'
import { Markdown } from '.'

const hills = scene({
  ...{ width: 1200, height: 460, sun: [0.7, 0.3], seed: 2.4 },
  ...{ sky: '#10131f', light: '#f1e3c4', land: '#7f8fc7' },
})

const article = `## The night shift of a queue

A queue is **polite**: it takes everything and *promises* nothing.[^1] At 02:10 ours held ~~400~~ 41,000 jobs, and [the graph](https://graphs.example/queue) looked like this.

![Dotted hills under a moon](/hills.svg "What 41,000 waiting jobs felt like.")

### What we changed

1. Count the **age** of the oldest job, not the length
2. Say no when it is older than a minute
   - with a \`429\`, so that the sender waits
   - and never without a line in the log

> [!TIP]
> A full queue that says so is healthier than an endless one.

\`\`\`ts title="src/queue.ts" {2}
export function add(job: Job) {
  if (oldest() > 60_000) throw new Full()
  queue.push(job)
}
\`\`\`

| Night     | Oldest job | Refused |
| :-------- | ---------: | ------: |
| Monday    |   3 h 20 m |       0 |
| Tuesday   |       58 s |     312 |

- [x] ship the limit
- [ ] sleep

[^1]: Only the worker at its other end can do that.
`

const answer = `The build got slower because **every test file starts its own database**.[^log] There are 214 files, and one start takes about 0.4 seconds.

### What it costs

With $n$ files that each wait $s$ seconds:

$$
t = n \\cdot s
$$

| Way           | One start | All of them |
| ------------- | --------: | ----------: |
| now           |     0.4 s |  **85.6 s** |
| one database  |    0.01 s |       2.1 s |

### What I would do

1. Start *one* database for the whole run
2. Give each file a schema of its own, in \`test/setup.ts\`:

   \`\`\`ts title="test/setup.ts" {3}
   export async function setup() {
     const name = \`test_\${process.pid}\`
     await sql(\`create schema \${name}\`)
     return () => sql(\`drop schema \${name} cascade\`)
   }
   \`\`\`

> [!WARNING]
> Two files write to \`public\` by name. They will fail once, and [the guide][guide] says how to find them.

- [x] read the log of Tuesday
- [ ] change the setup
- [ ] run it twice

![Minutes for each build](https://charts.example/build.png)

Shall I make that change?

[guide]: https://docs.example/schemas

[^log]: Counted over one week, without the runs that failed.
`

// A page would call KaTeX or Temml here. These two formulas are written out by hand.
const m = (tag: string, ...children: ReactNode[]) => createElement(tag, null, ...children)
const formulas = new Map([
  ['n', m('math', m('mi', 'n'))],
  ['s', m('math', m('mi', 's'))],
  [
    't = n \\cdot s',
    m('math', m('mi', 't'), m('mo', '='), m('mi', 'n'), m('mo', '·'), m('mi', 's')),
  ],
])
const renderMath = (tex: string) => formulas.get(tex)

function MarkdownDemo() {
  const [text, setText] = useState(article)
  const [length, setLength] = useState(answer.length)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  useEffect(() => () => clearInterval(timer.current), [])
  const streaming = length < answer.length

  const write = () => {
    clearInterval(timer.current)
    setLength(0)
    timer.current = setInterval(() => {
      setLength((now) => {
        if (now + 7 >= answer.length) clearInterval(timer.current)
        return Math.min(answer.length, now + 7)
      })
    }, 40)
  }
  const stop = () => {
    clearInterval(timer.current)
    setLength(answer.length)
  }

  return (
    <div style={{ display: 'grid', gap: 56, width: '100%', minWidth: 0 }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 24rem), 1fr))',
          gap: '32px 48px',
          alignItems: 'start',
        }}
      >
        <Field label="Your text" multiline rows={24} value={text} onValueChange={setText} />
        <Markdown headingLevel={2} images={(address) => address === hills}>
          {text.replace('/hills.svg', hills)}
        </Markdown>
      </div>
      <div style={{ display: 'grid', gap: 24, justifyItems: 'start', minWidth: 0 }}>
        <Button onClick={streaming ? stop : write}>
          {streaming ? 'show all of it' : 'write the answer again'}
        </Button>
        <Markdown streaming={streaming} headingLevel={2} renderMath={renderMath}>
          {answer.slice(0, length)}
        </Markdown>
      </div>
    </div>
  )
}

export default {
  title: 'Markdown',
  order: 121.5,
  wide: true,
  note: 'Real Markdown in, these components out. It trusts nothing in the text, and draws an answer while it is written.',
  code: '<Markdown streaming={state === "streaming"}>{text}</Markdown>',
  Demo: MarkdownDemo,
} satisfies Demo
