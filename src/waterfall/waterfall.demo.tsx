import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Waterfall } from '.'

const june = [
  { label: 'End of May', value: 420, total: true },
  { label: 'New plans', value: 96 },
  { label: 'Larger plans', value: 38 },
  { label: 'Left us', value: -54 },
  { label: 'After sales', total: true },
  { label: 'Pay', value: -148 },
  { label: 'Servers', value: -36 },
  { label: 'End of June', total: true },
]
const july = [
  { label: 'End of May', value: 60, total: true },
  { label: 'New plans', value: 42 },
  { label: 'Larger plans', value: 0 },
  { label: 'Left us', value: -88 },
  { label: 'After sales', total: true },
  { label: 'Pay', value: -148 },
  { label: 'Servers', value: null },
  { label: 'End of June', total: true },
]

const battery = [
  { label: 'Charge in the morning', value: 100, total: true },
  { label: 'Screen', value: -31.5 },
  { label: 'Maps, on the way to work and back', value: -22 },
  { label: 'Charged at the desk', value: 18 },
  { label: 'Music', value: -6.5 },
  { label: 'Looking for a network under the ground', value: -14 },
  { label: 'Left in the evening', total: true },
]

const views = ['a good month', 'below zero', 'loading', 'empty'] as const

function Money() {
  const [view, setView] = useState<(typeof views)[number]>('a good month')
  const none = view === 'loading' || view === 'empty'
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Waterfall
        label="money at the end of the month, in thousands"
        rows={none ? [] : view === 'below zero' ? july : june}
        loading={view === 'loading'}
        emptyText="nothing was booked yet"
      />
    </div>
  )
}

export default {
  title: 'Waterfall',
  order: 42.36,
  wide: true,
  note: 'How a number came about. Hollow bars add, bars of leaning lines take away, and full ones are the sum so far, which is worked out for you. A wire takes the end of each bar to the start of the next.',
  code: `<Waterfall label="money, in thousands" rows={[
  { label: 'End of May', value: 420, total: true },
  { label: 'New plans', value: 96 },
  { label: 'Pay', value: -148 },
  { label: 'End of June', total: true },
]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Money />
      <Waterfall
        label="what a day does to a battery"
        rows={battery}
        horizontal
        format={(value) => `${value.toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`}
      />
    </div>
  ),
} satisfies Demo
