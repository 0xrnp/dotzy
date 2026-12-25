import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Empty } from '../empty'
import { SegmentedControl } from '../toggle'
import { DotField, type DotFieldPattern } from '.'

const patterns: DotFieldPattern[] = ['wave', 'rain', 'still']

function DotFieldDemo() {
  const [pattern, setPattern] = useState<DotFieldPattern>('wave')
  const [invited, setInvited] = useState(0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 32, width: '100%' }}>
      <DotField
        pattern={pattern}
        style={{ padding: 'clamp(40px, 9vw, 110px) clamp(20px, 6vw, 72px)' }}
      >
        <h3 style={{ margin: 0, fontSize: 'clamp(30px, 5vw, 56px)', lineHeight: 1.1 }}>
          Tide tables for small boats
        </h3>
        <p style={{ maxWidth: '34em', margin: '16px 0 28px', color: 'var(--dw-quiet)' }}>
          Know when to leave and when to be back, for four hundred harbours, on paper or on your
          phone. Works without a signal.
        </p>
        <Button onClick={() => setInvited((n) => n + 1)}>
          {invited === 0
            ? 'Find my harbour'
            : `Asked ${invited} ${invited === 1 ? 'time' : 'times'}`}
        </Button>
      </DotField>
      <SegmentedControl
        label="pattern"
        options={patterns.map((value) => ({ value, label: value }))}
        value={pattern}
        onValueChange={setPattern}
        style={{ maxWidth: 420 }}
      />
      <DotField gap={12} color="accent" style={{ padding: 36, maxWidth: 560 }}>
        <Empty title="No trips yet">Plan one, and it waits for you here.</Empty>
      </DotField>
    </div>
  )
}

export default {
  title: 'DotField',
  order: 143,
  wide: true,
  note: 'A quiet field of dots behind a hero or an empty area. It swells around the pointer, a press sends out a ring, and it steps back behind words.',
  code: '<DotField pattern="wave"><h1>Tide tables</h1></DotField>',
  Demo: DotFieldDemo,
} satisfies Demo
