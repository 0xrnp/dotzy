import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { useLook } from '../look/provider'
import { Table } from '../table'
import { Chart, Sparkline } from '.'

const MINUTE = 60_000

/** Random-looking, but the same on every visit. */
const wave = (i: number, seed: number) =>
  Math.sin(i / 5 + seed) + 0.6 * Math.sin(i / 2.3 + seed * 3) + 0.4 * Math.sin(i * 1.7 + seed * 7)

const names = ['web', 'mobile', 'partners', 'import', 'reports'] as const
type Traffic = { at: Date } & Record<(typeof names)[number], number>

const traffic = (from: number, count: number, every: number): Traffic[] =>
  Array.from({ length: count }, (_, i) => {
    const n = from + i
    return {
      at: new Date(Date.UTC(2026, 10, 2, 3, 30) + n * every),
      web: Math.round(610 + 90 * wave(n, 1) + 60 * Math.sin(n / 19)),
      mobile: Math.round(390 + 50 * wave(n, 2)),
      partners: Math.round(240 + 30 * wave(n, 3) + 70 * Math.sin(n / 13)),
      import: Math.round(120 + 24 * wave(n, 4)),
      reports: Math.round(60 + 14 * wave(n, 5)),
    }
  })

const seconds = (value: number) => `${Math.round(value)} ms`

function Live() {
  const { motion } = useLook()
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (motion !== 'lively') return
    const timer = setInterval(() => setNow((n) => n + 1), 1500)
    return () => clearInterval(timer)
  }, [motion])
  return (
    <Chart
      label="requests a minute"
      data={traffic(now, 60, MINUTE)}
      x="at"
      series={names.map((key) => ({ key, label: key, signal: key === 'web' ? 'live' : undefined }))}
    />
  )
}

const deploys = [
  { day: new Date(2026, 9, 1), search: 212, checkout: 180 },
  { day: new Date(2026, 9, 8), search: 224, checkout: 176 },
  { day: new Date(2026, 9, 15), search: 251, checkout: 190 },
  { day: new Date(2026, 9, 22), search: null, checkout: 184 },
  { day: new Date(2026, 9, 29), search: null, checkout: 199 },
  { day: new Date(2026, 10, 5), search: 338, checkout: 188 },
  { day: new Date(2026, 10, 12), search: 392, checkout: 205 },
  { day: new Date(2026, 10, 19), search: 377, checkout: 610 },
  { day: new Date(2026, 10, 26), search: 441, checkout: 655 },
]

const cash = [
  { month: 'Jan', in: 42, out: -31 },
  { month: 'Feb', in: 38, out: -36 },
  { month: 'Mar', in: 51, out: -30 },
  { month: 'Apr', in: 47, out: -44 },
  { month: 'May', in: 0, out: -12 },
  { month: 'Jun', in: null, out: -28 },
  { month: 'Jul', in: 63, out: -35 },
  { month: 'Aug', in: 58, out: -41 },
]

const views = [
  'line',
  'area',
  'bar',
  'gaps',
  'one point',
  'loading',
  'empty',
  '5000 points',
] as const

function Views() {
  const [view, setView] = useState<(typeof views)[number]>('line')
  const [long] = useState(() => traffic(0, 1000, MINUTE))
  const series =
    view === '5000 points'
      ? names.map((key) => ({ key, label: key }))
      : [
          { key: 'web' as const, label: 'web' },
          { key: 'mobile' as const, label: 'mobile' },
        ]
  const few = traffic(0, 24, 60 * MINUTE)
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <fieldset className="choices">
        <legend className="ww-hidden">Chart data</legend>
        {views.map((name) => (
          <label key={name}>
            <input
              type="radio"
              name="chart-view"
              checked={view === name}
              onChange={() => setView(name)}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <Chart
        label="requests an hour"
        data={
          view === 'loading' || view === 'empty'
            ? []
            : view === 'one point'
              ? few.slice(0, 1)
              : view === 'gaps'
                ? few.map((row, i) => (i % 7 > 4 || i === 9 ? { ...row, web: Number.NaN } : row))
                : view === '5000 points'
                  ? long
                  : few
        }
        x="at"
        kind={view === 'area' ? 'area' : view === 'bar' ? 'bar' : 'line'}
        loading={view === 'loading'}
        emptyText="no requests yet"
        series={series}
      />
    </div>
  )
}

const hosts: { name: string; signal: Signal; word: string; load: (number | null)[] }[] = [
  { name: 'checkout', signal: 'idle', word: 'steady', load: [4, 5, 4, 6, 5, 7, 5, 6, 5, 4, 5, 6] },
  {
    name: 'search',
    signal: 'strained',
    word: 'rising since 10:00',
    load: [3, 3, 4, 3, 4, 4, 5, 7, 8, 8, 9, 11],
  },
  {
    name: 'orders-db',
    signal: 'failed',
    word: 'gone after a spike',
    load: [5, 6, 5, 6, 5, 6, null, null, 12, 14, 15, 1],
  },
]

function ChartDemo() {
  return (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Live />
      <Chart
        label="slowest answer, by week"
        data={deploys}
        x="day"
        format={seconds}
        height={220}
        thresholds={[{ value: 500, label: 'limit', signal: 'failed' }]}
        series={[
          { key: 'search', label: 'search', signal: 'strained' },
          { key: 'checkout', label: 'checkout', signal: 'failed' },
        ]}
      />
      <Chart
        label="money in and out, in lakh"
        data={cash}
        x="month"
        kind="bar"
        height={200}
        series={[
          { key: 'in', label: 'in' },
          { key: 'out', label: 'out' },
        ]}
      />
      <Views />
      <Table
        caption="load in the last hour"
        rows={hosts}
        rowKey={(host) => host.name}
        columns={[
          { key: 'name', header: 'host' },
          {
            key: 'load',
            header: 'load',
            cell: ({ name, load, signal, word }) => (
              <Sparkline values={load} signal={signal} label={`load of ${name}, ${word}`} />
            ),
          },
          { key: 'word', header: 'reading' },
        ]}
      />
    </div>
  )
}

export default {
  title: 'Chart',
  order: 90,
  wide: true,
  note: 'The line is a wire. Point at it, or use the arrow keys, and it lights up to that moment.',
  code: `<Chart label="requests a minute" data={rows} x="at" series={[{ key: 'web', label: 'web' }]} />
<Sparkline label="load, rising since 10:00" values={load} signal="strained" />`,
  Demo: ChartDemo,
} satisfies Demo
