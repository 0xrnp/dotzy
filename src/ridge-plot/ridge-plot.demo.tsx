import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { RidgePlot } from '.'

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const bell = (n: number) =>
  Math.sqrt(-2 * Math.log(1 - noise(n) * 0.9999)) * Math.cos(2 * Math.PI * noise(n + 0.37))

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
/** The temperature at every hour of a year. Days and nights are two hills in summer. */
const year = (warmer: number) =>
  months.map((label, month) => ({
    label,
    values: Array.from({ length: 720 }, (_, hour) => {
      const season = 10 - 11 * Math.cos(((month - 0.6) / 12) * 2 * Math.PI)
      const day = (1.5 + season / 5) * Math.sin(((hour % 24) / 24) * 2 * Math.PI - 2)
      return season + warmer + day + 2.6 * bell(hour + month * 1000)
    }),
  }))
const years = { 'an old year': year(0), 'last year': year(2.5) }

/** Visitors at every quarter of an hour, on 30 days. */
const days = Array.from({ length: 30 }, (_, day) => {
  const free = day % 7 > 4
  return {
    label: `June ${day + 1}`,
    curve: Array.from({ length: 97 }, (_, i) => {
      const hour = i / 4
      const hill = (at: number, wide: number) => Math.exp(-(((hour - at) / wide) ** 2))
      const visits = free
        ? 70 * hill(13 + noise(day) * 2, 3.6) + 30 * hill(20, 2)
        : 95 * hill(9 + noise(day), 1.5) + 45 * hill(13, 1.8) + 80 * hill(18.4 + noise(day + 40), 2)
      const waves = 0.75 + 0.5 * noise(day * 200 + i) * noise(day * 90 + Math.floor(i / 3))
      return Math.round(4 + visits * waves * (0.7 + 0.5 * noise(day + 9)))
    }),
  }
})

const views = ['an old year', 'last year', 'loading', 'empty'] as const

function Weather() {
  const [view, setView] = useState<(typeof views)[number]>('an old year')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <RidgePlot
        label="temperature of every hour, month by month"
        rows={view === 'loading' || view === 'empty' ? [] : years[view]}
        format={(value) => `${Math.round(value)} °C`}
        range={[-10, 36]}
        height={360}
        loading={view === 'loading'}
        emptyText="nothing was measured yet"
      />
    </div>
  )
}

export default {
  title: 'RidgePlot',
  order: 42.38,
  wide: true,
  note: 'Many curves one behind the other, to see at once how something is spread and how that changes. Give it the heights of each curve, or all single values. Point at it, or use the arrow keys: up and down from row to row, right to go along one.',
  code: `<RidgePlot label="temperature of every hour" rows={[
  { label: 'Jan', values: january },
  { label: 'Feb', values: february },
]} format={(value) => value + ' °C'} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Weather />
      <RidgePlot
        label="visitors through the day, in June"
        rows={days}
        range={[0, 24]}
        overlap={5}
        height={420}
        format={(hour) =>
          `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
        }
        labels={{ value: 'visitors' }}
      />
    </div>
  ),
} satisfies Demo
