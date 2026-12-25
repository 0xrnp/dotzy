import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Suggestions } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const rounds = [
  [
    'How much water on a hot day?',
    'Why does the skin split?',
    { text: 'Make me a plan', prompt: 'Make a plan for each week from May to September' },
    'What can stand beside them?',
  ],
  ['And when it rains?', 'Which pot is large enough?', 'Show me the sources'],
]

function SuggestionsDemo() {
  const [round, setRound] = useState(0)
  const [asked, setAsked] = useState('')
  const tries = useRef(0)
  return (
    <div style={{ display: 'grid', gap: 12, width: '100%', minWidth: 0 }}>
      <Suggestions
        items={rounds[round % rounds.length] ?? []}
        onPick={async (prompt) => {
          await wait(900)
          // The third one fails, to show what that looks like.
          if (++tries.current % 3 === 0) throw new Error('No connection')
          setAsked(prompt)
          setRound(round + 1)
        }}
        onPickError={() => {}}
      />
      <span style={{ color: 'var(--dz-quiet)', minHeight: '1.55em' }}>
        {asked ? `You asked: ${asked}` : null}
      </span>
      <Suggestions
        label="Closed"
        items={['Not while the answer is written']}
        onPick={() => {}}
        disabled
      />
    </div>
  )
}

export default {
  title: 'Suggestions',
  order: 105.6,
  note: 'What to ask next. One row that slides on a phone, and arrow keys between them.',
  code: '<Suggestions items={["Why does the skin split?"]} onPick={ask} />',
  Demo: SuggestionsDemo,
} satisfies Demo
