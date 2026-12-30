import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { BulletChart, type BulletRow } from '.'

const crore = (value: number) =>
  `${value < 0 ? '−' : ''}₹${Number(Math.abs(value).toFixed(2))} crore`
const share = (value: number) => `${Number(value.toFixed(1))}%`
const hours = (value: number) => `${Number(value.toFixed(1))} h`

const quarter: BulletRow[] = [
  {
    label: 'Sales',
    value: 4.2,
    target: 5,
    max: 6,
    ranges: [{ label: 'poor', to: 2.5 }, { label: 'fair', to: 4.5 }, { label: 'good' }],
    format: crore,
  },
  {
    label: 'Customers who stay for a second year',
    value: 91.5,
    target: 90,
    max: 100,
    ranges: [{ label: 'poor', to: 70 }, { label: 'fair', to: 85 }, { label: 'good' }],
    format: share,
  },
  {
    label: 'Time to a first answer',
    value: 6.5,
    target: 4,
    max: 12,
    ranges: [{ label: 'good', to: 4 }, { label: 'fair', to: 8 }, { label: 'poor' }],
    format: hours,
    lessIsBetter: true,
  },
  {
    label: 'New shops',
    value: 14,
    target: 8,
    max: 10,
    ranges: [{ label: 'poor', to: 3 }, { label: 'fair', to: 6 }, { label: 'good' }],
  },
  {
    label: 'Cash left over',
    value: -0.6,
    target: 0.5,
    min: -1,
    max: 1.5,
    ranges: [{ label: 'poor', to: 0 }, { label: 'fair', to: 0.4 }, { label: 'good' }],
    format: crore,
    signal: 'failed',
  },
  { label: 'Orders sent back', value: 0, target: 0, max: 40, lessIsBetter: true },
  { label: 'What visitors say, from 1 to 10', value: null, target: 8, max: 10 },
]
const before = quarter.map((row) => ({
  ...row,
  value: row.value ? row.value * 0.7 : row.value,
  signal: undefined,
}))

const views = ['this quarter', 'last quarter', 'loading', 'empty'] as const

function Goals() {
  const [view, setView] = useState<(typeof views)[number]>('this quarter')
  const rows = view === 'this quarter' ? quarter : view === 'last quarter' ? before : []
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <BulletChart
        label="goals of the quarter"
        rows={rows}
        loading={view === 'loading'}
        emptyText="no goals yet"
        signalLabels={{ failed: 'below zero' }}
      />
    </div>
  )
}

export default {
  title: 'BulletChart',
  order: 42.35,
  wide: true,
  note: 'Values against their targets, one row each, with a scale of its own. The closer the dots behind a bar, the worse the range.',
  code: `<BulletChart label="goals of the quarter" rows={[
  { label: 'Sales', value: 4.2, target: 5, max: 6,
    ranges: [{ label: 'poor', to: 2.5 }, { label: 'fair', to: 4.5 }, { label: 'good' }] },
  { label: 'Hours to an answer', value: 6.5, target: 4, max: 12, lessIsBetter: true },
]} />`,
  Demo: Goals,
} satisfies Demo
