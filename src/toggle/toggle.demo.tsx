import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl, Toggle } from '.'

const ranges = [
  { value: 'hour', label: 'hour' },
  { value: 'day', label: 'day' },
  { value: 'week', label: 'week' },
  { value: 'year', label: 'year', disabled: true },
]

function ToggleDemo() {
  const [range, setRange] = useState('day')
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <Toggle>follow logs</Toggle>
        <Toggle defaultPressed>wrap lines</Toggle>
        <Toggle disabled>record</Toggle>
      </div>
      <SegmentedControl label="Range" options={ranges} value={range} onValueChange={setRange} />
      <SegmentedControl
        label="Density"
        options={[
          { value: 'compact', label: 'compact' },
          { value: 'roomy', label: 'comfortable, with more space' },
        ]}
      />
      <SegmentedControl label="Locked" options={ranges} defaultValue="week" disabled />
    </div>
  )
}

export default {
  title: 'Toggle',
  order: 16,
  note: 'A toggle stays pressed. In a segmented control one is always chosen and the wire follows.',
  code: '<SegmentedControl label="Range" options={ranges} value={range} onValueChange={setRange} />',
  Demo: ToggleDemo,
} satisfies Demo
