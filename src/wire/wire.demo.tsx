import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { RadioGroup } from '../radio-group'
import { SegmentedControl } from '../toggle'
import { Wire } from '.'

const signals: [Signal, string][] = [
  ['idle', 'Nothing to report.'],
  ['lit', 'Chosen, or it has the focus.'],
  ['live', 'Connected and healthy.'],
  ['busy', 'Working, for an unknown time.'],
  ['done', 'Finished.'],
  ['strained', 'Working, but not well.'],
  ['failed', 'A failure broke it here, and went no further.'],
  ['down', 'A failure went straight through.'],
  ['open', 'Not connected, on purpose.'],
]

const colors = ['theme', 'good', '#8b7cf6']

function WireDemo() {
  const [signal, setSignal] = useState<Signal>('live')
  const [color, setColor] = useState('theme')
  return (
    <div style={{ width: '100%' }}>
      <Wire
        signal={signal}
        color={color === 'theme' ? undefined : color}
        options={{ strands: 3 }}
      />
      <p>{signals.find(([name]) => name === signal)?.[1]}</p>
      <RadioGroup
        label="signal"
        direction="row"
        options={signals.map(([value]) => ({ value, label: value }))}
        value={signal}
        onValueChange={setSignal}
      />
      <SegmentedControl
        label="color"
        options={colors.map((value) => ({ value, label: value }))}
        value={color}
        onValueChange={setColor}
      />
    </div>
  )
}

export default {
  title: 'Wire',
  order: 1,
  note: 'The one drawing every component uses. Nine signals cover every state, in any colour.',
  code: '<Wire signal="busy" value={0.6} color="good" />',
  Demo: WireDemo,
} satisfies Demo
