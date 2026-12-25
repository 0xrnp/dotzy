import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Histogram } from '.'

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const bell = (n: number) =>
  Math.sqrt(-2 * Math.log(1 - noise(n) * 0.9999)) * Math.cos(2 * Math.PI * noise(n + 0.37))

/** Answer times: most are quick, a few are slow, and some wait for a full timeout. */
const answers = (count: number, middle: number, wide: number, stuck: number) =>
  Array.from({ length: count }, (_, i) =>
    noise(i + 0.77) < stuck ? 30_000 : Math.round(middle * Math.exp(wide * bell(i))),
  )
const before = answers(20_000, 180, 0.42, 0)
const after = answers(20_000, 120, 0.35, 0.004)
const ms = (value: number) => `${Math.round(value).toLocaleString('en-GB')} ms`

const cups = Array.from({ length: 120 }, (_, i) => Math.max(0, Math.round(2.4 + 1.5 * bell(i))))

const views = ['before', 'after', 'loading', 'empty'] as const

function Answers() {
  const [view, setView] = useState<(typeof views)[number]>('before')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Histogram
        label="time to answer, 20,000 requests"
        values={view === 'before' ? before : view === 'after' ? after : []}
        format={ms}
        loading={view === 'loading'}
        emptyText="no requests yet"
      />
    </div>
  )
}

export default {
  title: 'Histogram',
  order: 42.3,
  note: 'Give it every single value. It finds the bars and the percentiles, and values far out share one open bar at the end.',
  code: `<Histogram label="time to answer" values={times} format={(ms) => ms + ' ms'} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Answers />
      <Histogram
        label="cups of tea in a day, 120 people"
        values={cups}
        percentiles={[50]}
        labels={{ percentile: () => 'half have at most' }}
        height={120}
        color="good"
      />
    </div>
  ),
} satisfies Demo
