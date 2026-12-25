import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Scatter } from '.'

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
/** The sum of a few is close to a bell curve. */
const bell = (n: number) => noise(n) + noise(n + 0.31) + noise(n + 0.67) - 1.5

const towns = [
  { town: 'Amberford', area: 'coast', rent: 41, pay: 78, people: 890_000 },
  { town: 'Brackwell', area: 'coast', rent: 33, pay: 66, people: 410_000 },
  { town: 'Corrin', area: 'coast', rent: 29, pay: 58, people: 150_000 },
  { town: 'Dunmere', area: 'coast', rent: 36, pay: 61, people: 230_000 },
  { town: 'Eastlow', area: 'coast', rent: 24, pay: 52, people: 74_000 },
  { town: 'Fennick', area: 'hills', rent: 14, pay: 39, people: 38_000 },
  { town: 'Garrowby', area: 'hills', rent: 18, pay: 46, people: 96_000 },
  { town: 'Hollin Gate', area: 'hills', rent: 12, pay: 34, people: 21_000 },
  { town: 'Inverlay', area: 'hills', rent: 21, pay: 44, people: 180_000 },
  { town: 'Kestrel Moor', area: 'hills', rent: 16, pay: 41, people: 52_000 },
  { town: 'Larkhurst', area: 'plain', rent: 22, pay: 57, people: 620_000 },
  { town: 'Millbrook', area: 'plain', rent: 19, pay: 53, people: 310_000 },
  { town: 'Norrington', area: 'plain', rent: 26, pay: 64, people: 1_240_000 },
  { town: 'Oxley', area: 'plain', rent: 17, pay: 48, people: 125_000 },
  { town: 'Penhollow', area: 'plain', rent: 23, pay: 49, people: 88_000 },
]
const later = towns.map((row, i) => ({
  ...row,
  rent: Math.round(row.rent * (1.12 + 0.22 * noise(i))),
  pay: Math.round(row.pay * (1.04 + 0.12 * noise(i + 40))),
  people: Math.round(row.people * (0.95 + 0.2 * noise(i + 80))),
}))

const START = Date.UTC(2026, 10, 2, 3, 30)
const services = ['search', 'checkout', 'images'] as const
const requests = Array.from({ length: 5000 }, (_, i) => {
  const service = services[Math.floor(noise(i + 0.5) * 3)] ?? 'search'
  const hour = noise(i + 0.9) * 8
  const middle = { search: 260, checkout: 520, images: 70 }[service]
  const jam = service === 'checkout' && hour > 5 && hour < 6 ? 1.9 : 1
  return {
    at: new Date(START + hour * 3_600_000),
    ms: Math.max(4, Math.round(middle * jam * (1 + 0.55 * bell(i)))),
    service,
  }
})
const ms = (value: number) => `${Math.round(value)} ms`

const views = ['2025', '2026', 'loading', 'empty'] as const

function Towns() {
  const [view, setView] = useState<(typeof views)[number]>('2025')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Scatter
        label="rent and pay in 15 towns"
        data={view === '2025' ? towns : view === '2026' ? later : []}
        x="pay"
        y="rent"
        size="people"
        group="area"
        name="town"
        xLabel="pay, in thousands a year"
        yLabel="rent, in thousands a year"
        loading={view === 'loading'}
        emptyText="no towns yet"
      />
    </div>
  )
}

export default {
  title: 'Scatter',
  order: 42.1,
  wide: true,
  note: 'One mark for each row, with a shape for each group. Point at one, or walk from one to the next with the arrow keys. Press a group to keep it in front.',
  code: '<Scatter label="rent and pay" data={towns} x="pay" y="rent" size="people" group="area" name="town" />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 48, width: '100%', minWidth: 0 }}>
      <Towns />
      <Scatter
        label="5,000 answers in one day"
        data={requests}
        x="at"
        y="ms"
        group="service"
        groups={[{ key: 'images' }, { key: 'search' }, { key: 'checkout', color: 'series5' }]}
        xLabel="time"
        yLabel="time to answer"
        formatY={ms}
      />
    </div>
  ),
} satisfies Demo
