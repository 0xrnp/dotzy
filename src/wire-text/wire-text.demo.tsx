import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { SegmentedControl } from '../toggle'
import { WireText } from '.'

const signals = (['done', 'live', 'strained', 'failed'] satisfies Signal[]).map((value) => ({
  value,
  label: value,
}))

function WireTextDemo() {
  const [signal, setSignal] = useState<(typeof signals)[number]['value']>('done')
  return (
    <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <WireText as="p" signal={signal}>
        made of wires
      </WireText>
      <SegmentedControl
        label="signal"
        options={signals}
        value={signal}
        onValueChange={setSignal}
        style={{ maxWidth: 420 }}
      />
    </div>
  )
}

export default {
  title: 'WireText',
  order: 0,
  wide: true,
  note: 'Large text drawn with wires, for a name or a title. Point at it. It is still real text for search and screen readers.',
  code: '<WireText>your name</WireText>',
  Demo: WireTextDemo,
} satisfies Demo
