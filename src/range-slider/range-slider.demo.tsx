import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { type Range, RangeSlider } from '.'

const rooms = [38, 45, 52, 60, 64, 75, 90, 120, 140, 185]

function RangeSliderDemo() {
  const [price, setPrice] = useState<Range>([50, 120])
  const found = rooms.filter((room) => room >= price[0] && room <= price[1]).length
  return (
    <div style={{ display: 'grid', gap: 16, width: '100%' }}>
      <RangeSlider
        label="price for a night"
        value={price}
        onValueChange={setPrice}
        max={200}
        step={5}
        format={{ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }}
        description={`${found} of ${rooms.length} rooms.`}
      />
      <RangeSlider
        label="quiet hours"
        defaultValue={[13, 14]}
        max={24}
        format={(hour) => `${hour}:00`}
        error="Leave at least two hours for deliveries."
      />
      <RangeSlider label="set by your landlord" defaultValue={[20, 45]} disabled />
    </div>
  )
}

export default {
  title: 'Range slider',
  order: 17.1,
  note: 'Two ends on one wire. What is between them is lit.',
  code: '<RangeSlider label="price" value={price} onValueChange={setPrice} max={200} />',
  Demo: RangeSliderDemo,
} satisfies Demo
