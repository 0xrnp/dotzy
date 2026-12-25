import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Radar } from '.'

const views = ['this year', 'last year', 'a value is missing', 'loading', 'empty'] as const
const skills = [
  { key: 'design', label: 'design' },
  { key: 'code', label: 'code' },
  { key: 'writing', label: 'writing' },
  { key: 'research', label: 'talking to customers' },
  { key: 'data', label: 'data' },
  { key: 'operations', label: 'running it at night' },
]

function Teams() {
  const [view, setView] = useState<(typeof views)[number]>('this year')
  const then = view === 'last year'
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
      <Radar
        label="what the teams are good at, out of 10"
        axes={none ? [] : skills}
        max={10}
        loading={view === 'loading'}
        emptyText="nobody answered yet"
        series={[
          {
            key: 'harbour',
            label: 'Harbour',
            values: then
              ? [4, 6, 3, 5, 6, 8]
              : view === 'a value is missing'
                ? [8, null, 6, 9, 5, 3]
                : [8, 5, 6, 9, 5, 3],
          },
          {
            key: 'lantern',
            label: 'Lantern',
            values: then ? [2, 7, 3, 2, 6, 5] : [3, 9, 4, 4, 8, 7],
          },
        ]}
      />
    </div>
  )
}

export default {
  title: 'Radar',
  order: 42.4,
  wide: true,
  note: 'Each shape is one closed wire. Point at an axis, or use the arrow keys, to read all shapes there. Point at a name to see its shape alone.',
  code: `<Radar label="skills, out of 10" max={10}
  axes={[{ key: 'code', label: 'code' }, { key: 'design', label: 'design' }, { key: 'data', label: 'data' }]}
  series={[{ key: 'team', label: 'Harbour', values: [5, 8, 4] }]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Teams />
      <Radar
        label="three bicycles, each axis with its own scale"
        axes={[
          { key: 'range', label: 'range, km', max: 150 },
          { key: 'speed', label: 'speed, km/h', max: 50 },
          { key: 'weight', label: 'load it can carry, kg', max: 200 },
          { key: 'charge', label: 'charges in a week', max: 7 },
          { key: 'price', label: 'price, thousand', max: 120 },
        ]}
        series={[
          { key: 'heron', label: 'Heron', values: [120, 25, 140, 2, 95] },
          { key: 'finch', label: 'Finch', values: [60, 45, 80, 5, 70], color: 'series4' },
          { key: 'crane', label: 'Crane', values: [90, 25, 190, 3, 110] },
        ]}
      />
    </div>
  ),
} satisfies Demo
