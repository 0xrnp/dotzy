import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { useDotwork } from '../look/provider'
import { RadioGroup } from '../radio-group'
import { Donut, type DonutPart } from '.'

const spent: DonutPart[] = [
  { key: 'servers', label: 'servers', value: 48200 },
  { key: 'database', label: 'database', value: 31750 },
  { key: 'storage', label: 'storage', value: 18400 },
  { key: 'traffic', label: 'traffic out of the network', value: 12100 },
  { key: 'search', label: 'search', value: 7300 },
  { key: 'logs', label: 'logs', value: 5200 },
  { key: 'mail', label: 'mail', value: 1900 },
  { key: 'domains', label: 'domains', value: 840 },
  { key: 'backups', label: 'backups', value: 460 },
]
const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`

function Tests() {
  const { motion } = useDotwork()
  const [run, setRun] = useState(180)
  useEffect(() => {
    if (motion !== 'lively') return
    const timer = setInterval(() => setRun((n) => (n >= 412 ? 40 : Math.min(412, n + 31))), 1600)
    return () => clearInterval(timer)
  }, [motion])
  const failed = Math.floor(run / 90)
  return (
    <Donut
      label="tests in this run"
      size={168}
      totalLabel="tests"
      parts={[
        { key: 'passed', label: 'passed', value: run - failed, signal: 'live', color: 'good' },
        { key: 'failed', label: 'broken', value: failed, signal: 'failed' },
        { key: 'waiting', label: 'waiting', value: 412 - run, color: 'var(--dw-quiet)' },
      ]}
      signalLabels={{ live: 'and counting' }}
    />
  )
}

const views = ['6 and others', 'one part', 'loading', 'empty'] as const

function Views() {
  const [view, setView] = useState<(typeof views)[number]>('6 and others')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Donut
        label="what the month cost"
        parts={view === '6 and others' ? spent : view === 'one part' ? spent.slice(0, 1) : []}
        format={rupees}
        loading={view === 'loading'}
        emptyText="no bills yet"
      />
    </div>
  )
}

export default {
  title: 'Donut',
  order: 42,
  note: 'Shares of a whole. Each part has lanes of its own, so it can be told apart without colour. Point at one, or use the arrow keys.',
  code: `<Donut label="what the month cost" parts={[{ key: 'db', label: 'database', value: 317 }]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Views />
      <Tests />
    </div>
  ),
} satisfies Demo
