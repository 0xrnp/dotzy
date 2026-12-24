import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Slider } from '.'

function SliderDemo() {
  const [share, setShare] = useState(40)
  return (
    <div style={{ display: 'grid', gap: 16, width: '100%' }}>
      <Slider
        label="share of users"
        value={share}
        onValueChange={setShare}
        format={(n) => `${n}%`}
      />
      <Slider label="empty" format={(n) => `${n} seats`} max={20} />
      <Slider
        label="monthly budget before anyone gets asked to approve the spend"
        defaultValue={100000}
        max={100000}
        step={5000}
        format={{ style: 'currency', currency: 'INR', maximumFractionDigits: 0 }}
      />
      <Slider label="locked by your plan" defaultValue={50} disabled />
    </div>
  )
}

export default {
  title: 'Slider',
  order: 11,
  note: 'The lit part of the wire is the value.',
  code: '<Slider label="share of users" value={share} onValueChange={setShare} />',
  Demo: SliderDemo,
} satisfies Demo
