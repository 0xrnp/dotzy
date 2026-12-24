import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { NumberField } from '.'

function NumberFieldDemo() {
  const [seats, setSeats] = useState<number | null>(3)
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <NumberField
        label="Seats"
        min={1}
        max={50}
        value={seats}
        onValueChange={setSeats}
        description="From 1 to 50."
        error={seats === null ? 'Enter a number of seats.' : undefined}
      />
      <NumberField
        label="Monthly limit"
        defaultValue={125000}
        step={500}
        format={{ style: 'currency', currency: 'INR', maximumFractionDigits: 0 }}
      />
      <NumberField
        label="Sample rate"
        defaultValue={0.25}
        step={0.05}
        min={0}
        max={1}
        format={{ style: 'percent' }}
      />
      <NumberField label="Replicas" defaultValue={2} disabled />
    </div>
  )
}

export default {
  title: 'Number field',
  order: 17,
  note: 'Type it, step it with the buttons or arrows. Written the way the visitor writes numbers.',
  code: '<NumberField label="Seats" min={1} max={50} value={seats} onValueChange={setSeats} />',
  Demo: NumberFieldDemo,
} satisfies Demo
