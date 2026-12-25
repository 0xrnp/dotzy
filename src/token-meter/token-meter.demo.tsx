import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { TokenMeter, type TokenPart } from '.'

const LIMIT = 200_000
const parts = (answer: number): TokenPart[] => [
  { id: 'system', label: 'System', tokens: 6200, note: 'and 14 tools' },
  { id: 'files', label: 'Files', tokens: 91_400, note: '12 files' },
  { id: 'chat', label: 'Chat', tokens: 38_750 },
  { id: 'answer', label: 'Answer', tokens: answer },
]

function TokenMeterDemo() {
  const [answer, setAnswer] = useState(2100)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!busy) return
    const timer = setInterval(() => setAnswer((n) => Math.min(76_000, n + 1300)), 120)
    return () => clearInterval(timer)
  }, [busy])
  const full = answer >= 76_000

  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0 }}>
      <div>
        <TokenMeter parts={parts(answer)} limit={LIMIT} busy={busy && !full} />
        <div style={{ marginTop: 16 }}>
          <Button
            variant="quiet"
            onClick={() => {
              setAnswer(2100)
              setBusy(true)
            }}
          >
            write a long answer
          </Button>
        </div>
      </div>
      <TokenMeter label="A new chat" parts={[]} limit={32_000} />
    </div>
  )
}

export default {
  title: 'TokenMeter',
  order: 105.4,
  note: 'What fills the context, in parts that you can tell apart without colour. It warns in time.',
  code: '<TokenMeter parts={parts} limit={200_000} />',
  Demo: TokenMeterDemo,
} satisfies Demo
