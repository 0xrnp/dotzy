import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { BoxPlot } from '.'

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const bell = (n: number) =>
  Math.sqrt(-2 * Math.log(1 - noise(n) * 0.9999)) * Math.cos(2 * Math.PI * noise(n + 0.37))

const answers = (label: string, seed: number, middle: number, wide: number, count = 4000) => ({
  label,
  values: Array.from({ length: count }, (_, i) =>
    Math.round(middle * Math.exp(wide * bell(i + seed * 10_000))),
  ),
})
const regions = [
  answers('Mumbai', 1, 90, 0.28),
  answers('Frankfurt', 2, 140, 0.2),
  answers('Oregon', 3, 210, 0.34),
  answers('São Paulo', 4, 200, 0.16),
  answers('Sydney', 5, 260, 0.22),
]
const later = [
  answers('Mumbai', 6, 80, 0.2),
  answers('Frankfurt', 7, 120, 0.2),
  answers('Oregon', 8, 130, 0.24),
  answers('São Paulo', 9, 190, 0.3),
  { label: 'Sydney', values: [] },
]
const ms = (value: number) => `${Math.round(value).toLocaleString('en-GB')} ms`

const builds = [
  { label: 'Website', min: 1.8, q1: 2.4, median: 2.9, q3: 3.6, max: 5.1, outliers: [7.2, 9.8] },
  { label: 'Phone app, with all of its tests', min: 8, q1: 10.5, median: 13, q3: 14, max: 18.5 },
  { label: 'API', min: 3.1, q1: 4.2, median: 4.6, q3: 6.8, max: 10.2, outliers: [12.9] },
  { label: 'Docs', min: 0.6, q1: 0.7, median: 0.8, q3: 1.1, max: 1.5 },
]

const views = ['before', 'after', 'without outliers', 'loading', 'empty'] as const

function Regions() {
  const [view, setView] = useState<(typeof views)[number]>('before')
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
      <BoxPlot
        label="time to answer by region, 4,000 requests each"
        groups={none ? [] : view === 'after' ? later : regions}
        outliers={view !== 'without outliers'}
        format={ms}
        loading={view === 'loading'}
        emptyText="no requests yet"
      />
    </div>
  )
}

export default {
  title: 'BoxPlot',
  order: 42.35,
  note: 'The box is the middle half of the values and the bar in it the median. Whiskers reach to the last value that is not far out, and dots are what lies beyond. Point at a group to read its numbers.',
  code: `<BoxPlot label="time to answer" groups={[
  { label: 'Mumbai', values: times },
  { label: 'Oregon', min: 90, q1: 170, median: 210, q3: 265, max: 400 },
]} format={(ms) => ms + ' ms'} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Regions />
      <BoxPlot
        label="minutes that a build takes, by project"
        groups={builds}
        horizontal
        color="good"
      />
    </div>
  ),
} satisfies Demo
