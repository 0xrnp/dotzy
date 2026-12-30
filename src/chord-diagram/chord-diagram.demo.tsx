import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { ChordDiagram } from '.'

const cities = ['Porto', 'Lyon', 'Hamburg', 'Gdańsk', 'Bologna', 'Rotterdam']
/** Thousands of people who moved in a year, from the city of the row to that of the column. */
const now = [
  [0, 14, 9, 1, 4, 12],
  [8, 0, 6, 1, 11, 5],
  [5, 4, 0, 6, 3, 16],
  [2, 3, 21, 0, 2, 13],
  [3, 12, 7, 1, 0, 6],
  [6, 5, 11, 2, 3, 0],
]
const before = now.map((row, from) =>
  row.map((value, to) => (from === 3 ? value / 3 : to === 0 ? value * 2.5 : value)),
)

const parts = ['web', 'login', 'search', 'basket', 'orders', 'stock', 'prices', 'mail']
const small = ['maps', 'images', 'reviews', 'gifts', 'tax', 'returns', 'chat']
const calls = [
  ...parts.flatMap((from, i) =>
    parts.map((to, k) => ({ from, to, value: i === k ? i * 9 : ((i * 7 + k * 5) % 11) * 12 })),
  ),
  ...small.map((from, i) => ({ from, to: parts[i % 3] ?? 'web', value: 12 + i * 3 })),
  ...small.map((to, i) => ({ from: 'web', to, value: 20 - i * 2 })),
]

const views = ['this year', 'ten years ago', 'loading', 'empty'] as const

function Moving() {
  const [view, setView] = useState<(typeof views)[number]>('this year')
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
      <ChordDiagram
        label="people who moved from city to city, in thousands"
        data={none ? [] : { names: cities, values: view === 'this year' ? now : before }}
        loading={view === 'loading'}
        emptyText="nobody moved yet"
      />
    </div>
  )
}

export default {
  title: 'ChordDiagram',
  order: 42.75,
  wide: true,
  note: 'What flows between the members of one group, both ways. An arc is as long as what leaves it, and a bundle is as wide at each end as what leaves there. For what goes one way, from step to step, use a Sankey. Point at a name or a bundle, or use the arrow keys.',
  code: `<ChordDiagram label="people who moved" data={{
  names: ['Porto', 'Lyon', 'Hamburg'],
  values: [[0, 14, 9], [8, 0, 6], [5, 4, 0]],
}} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Moving />
      <ChordDiagram
        label="calls a second between 15 services"
        data={calls}
        colors={{ web: 'series3', search: 'series4', orders: 'series5' }}
      />
    </div>
  ),
} satisfies Demo
