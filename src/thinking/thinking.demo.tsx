import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Prose } from '../prose'
import { type AnswerSource, SourceMark, Sources } from '../sources'
import { Suggestions } from '../suggestions'
import { ToolCall } from '../tool-call'
import { Thinking } from '.'

const thought = `The invoice shows the day before the one that was chosen. That smells like a time zone.

The form sends 2026-03-01 without a time. The server reads it as midnight in UTC. The page writes it in the time of the visitor, and in Lima that is still the evening of 28 February.

I could move the time to noon. That hides it for most people, but not for all of them, and the next one who reads the code would not know why.

A day is not a moment. It should stay a day: keep the text as it came, and write it without a time zone. Two places write it, the page and the PDF. I will check that both use formatDay.`

const plan = `They ask when to water, but the pot matters more than the hour. A bed holds water for days, a pot of 20 litres does not.

I will look for what people with a balcony write, and say it in a few lines.`

// Invented sites, on a name that is kept free for examples.
const sources: AnswerSource[] = [
  {
    id: 'guide',
    title: 'Growing tomatoes on a balcony',
    url: 'https://garden.example/tomatoes',
    excerpt: 'Water in the morning, at the root, until it runs out of the pot.',
  },
  {
    id: 'soil',
    title: 'What a pot does to the soil in it',
    url: 'https://soil.example/pots',
    excerpt: 'A pot of 20 litres dries out four times as fast as a bed.',
  },
]
const answer =
  'Water them every morning, slowly, until it runs out of the pot. {guide} A pot dries out much faster than a bed, so on hot days they need it twice. {soil} Put a finger in the soil first: if it is wet two centimetres down, wait.'

const TICK = 30
const LETTERS = 3
const THOUGHT = Math.ceil(plan.length / LETTERS)
const SEARCHED = THOUGHT + 50
const WRITTEN = SEARCHED + Math.ceil(answer.length / LETTERS)

/** Everything an answer is made of, one after the other. */
function WholeAnswer() {
  const [question, setQuestion] = useState('When should I water tomatoes on a balcony?')
  const [tick, setTick] = useState(0)
  const over = tick >= WRITTEN
  useEffect(() => {
    if (over) return
    const timer = setInterval(() => setTick((n) => n + 1), TICK)
    return () => clearInterval(timer)
  }, [over])
  const searched = tick >= SEARCHED
  const text = answer.slice(0, Math.max(0, tick - SEARCHED) * LETTERS)

  return (
    <div
      style={{
        display: 'grid',
        gap: 8,
        minWidth: 0,
        maxWidth: '42rem',
        minHeight: 420,
        alignContent: 'start',
      }}
    >
      <strong>{question}</strong>
      <div key={question} style={{ display: 'grid', gap: 8, minWidth: 0 }}>
        <Thinking
          text={plan.slice(0, tick * LETTERS)}
          state={tick < THOUGHT ? 'thinking' : 'done'}
        />
        {tick < THOUGHT ? null : (
          <ToolCall
            name="search_pages"
            summary="tomatoes in pots, how often to water"
            state={searched ? 'done' : 'running'}
            input={{ query: 'tomatoes in pots, how often to water', most: 5 }}
            output={searched ? sources.map(({ title, url }) => ({ title, url })) : undefined}
          />
        )}
        {searched ? (
          <Sources sources={sources} state={over ? 'done' : 'streaming'}>
            <Prose>
              {text
                .replace(/ ?\{\w*$/, '')
                .split(/[{}]/)
                .map((part, i) =>
                  // biome-ignore lint/suspicious/noArrayIndexKey: the parts only grow at the end
                  i % 2 === 0 ? part : <SourceMark key={i} id={part} />,
                )}
            </Prose>
          </Sources>
        ) : null}
      </div>
      <Suggestions
        disabled={!over}
        items={['How much on a hot day?', 'Why does the skin split?', 'Which pot is large enough?']}
        onPick={(next) => {
          setQuestion(next)
          setTick(0)
        }}
      />
    </div>
  )
}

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
      <WholeAnswer />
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
