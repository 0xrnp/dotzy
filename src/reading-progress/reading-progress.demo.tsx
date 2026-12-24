import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Prose } from '../prose'
import { ScrollArea } from '../scroll-area'
import { Switch } from '../switch'
import { ReadingProgress } from '.'

function ReadingProgressDemo() {
  const text = useRef<HTMLElement>(null)
  const [everywhere, setEverywhere] = useState(false)
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <div>
        <ReadingProgress inline target={text} label="Read of the lighthouse notes" />
        <ScrollArea label="Lighthouse notes" style={{ height: 230 }}>
          <article ref={text} style={{ paddingBlock: 12 }}>
            <Prose>
              <h3>What the keeper wrote down</h3>
              <p>
                The log of a lighthouse has one line for each night: when the lamp was lit, when it
                was put out, and what the weather did in between. Most lines say the same thing.
              </p>
              <p>
                That is the point of them. A line that says nothing happened is proof that someone
                was there to see nothing happen. A missing line is the only one that asks a
                question.
              </p>
              <p>
                We kept the same kind of log for a queue of jobs. A worker wrote a line when it took
                a job and another when it was done, and the pairs were boring for eleven weeks.
              </p>
              <p>
                Then a first line came without its second. Nobody had to guess which job was lost,
                or when, or who had it. The hole in the log had the shape of the answer.
              </p>
              <p>
                Write down that you were there. It costs a line, and you only notice what it was for
                on the night when it is not.
              </p>
            </Prose>
          </article>
        </ScrollArea>
      </div>
      <Switch checked={everywhere} onCheckedChange={setEverywhere}>
        Along the top of this page too
      </Switch>
      {everywhere ? <ReadingProgress /> : null}
    </div>
  )
}

export default {
  title: 'ReadingProgress',
  order: 121,
  note: 'A wire that fills as you read: the whole page, one article, or a box that scrolls.',
  code: '<ReadingProgress target={article} />',
  Demo: ReadingProgressDemo,
} satisfies Demo
