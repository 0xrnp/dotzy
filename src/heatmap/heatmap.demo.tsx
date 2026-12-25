import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Heatmap } from '.'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}

/** Busy mornings and evenings, quiet nights, and a shop that is shut on Sunday evening. */
const week = (seed: number) =>
  days.map((_, day) =>
    hours.map((_, hour) => {
      if (day === 6 && hour > 17) return null
      const morning = Math.exp(-((hour - 10) ** 2) / 8)
      const evening = Math.exp(-((hour - 18.5) ** 2) / 6)
      const calm = day > 4 ? 0.55 : 1
      const orders =
        90 * calm * (0.8 * morning + evening) * (0.7 + 0.6 * noise(day * 31 + hour + seed))
      return hour < 6 ? 0 : Math.round(orders)
    }),
  )

const teams = ['search', 'checkout', 'images', 'mail']
const causes = ['a change of ours', 'the network', 'a full disk', 'too many visitors', 'not known']
const failures = [
  [9, 2, 1, 4, 1],
  [14, 3, 0, 7, 2],
  [2, 1, 6, 1, 0],
  [1, 5, 0, 0, null],
]

const views = ['last week', 'this week', 'loading', 'empty'] as const

function Orders() {
  const [view, setView] = useState<(typeof views)[number]>('last week')
  const values = view === 'empty' ? [] : week(view === 'last week' ? 0 : 500)
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Heatmap
        label="orders by day and hour"
        rows={days}
        columns={hours}
        values={values}
        format={(value) => `${value} orders`}
        loading={view === 'loading'}
        emptyText="no orders yet"
      />
    </div>
  )
}

export default {
  title: 'Heatmap',
  order: 42.2,
  wide: true,
  note: 'Rows by columns. More is larger as well as brighter, nothing is a small dot, and a missing value has no dot. Every place can be reached with the arrow keys.',
  code: `<Heatmap label="orders" rows={['Mon', 'Tue']} columns={['09', '10', '11']} values={[[4, 9, 2], [1, 0, 7]]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 48, width: '100%', minWidth: 0 }}>
      <Orders />
      <div style={{ maxWidth: 460 }}>
        <Heatmap
          label="what broke, and why, this year"
          rows={teams}
          columns={causes}
          values={failures}
          color="strain"
        />
      </div>
    </div>
  ),
} satisfies Demo
