import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Sentence } from '.'

const lines = [
  'when orders-db fails, buy stops.',
  'when orders-db fails, search still works.',
  'when the mail server fails, search still works.',
  'nothing is failing.',
  'when the payment provider in ap-south-1 stops answering, buy and refunds stop, but browsing, search and saved carts carry on as usual.',
  '',
]

function SentenceDemo() {
  const [at, setAt] = useState(0)
  return (
    <div style={{ width: '100%' }}>
      <Sentence>{lines[at] ?? ''}</Sentence>
      <Button variant="quiet" onClick={() => setAt((n) => (n + 1) % lines.length)}>
        say the next thing
      </Button>
    </div>
  )
}

export default {
  title: 'Sentence',
  order: 31,
  note: 'When the text changes, only the new words move.',
  code: '<Sentence>when orders-db fails, buy stops.</Sentence>',
  Demo: SentenceDemo,
} satisfies Demo
