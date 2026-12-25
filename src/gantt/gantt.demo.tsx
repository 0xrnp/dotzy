import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl, Toggle } from '../toggle'
import { Gantt, type GanttChange, type GanttTask } from '.'

/** A small ferry comes out of the water for the winter. */
const ferry: readonly GanttTask[] = [
  {
    id: 'haul',
    label: 'Haul out',
    group: 'Hull',
    start: '2026-10-05',
    end: '2026-10-06',
    progress: 1,
  },
  {
    id: 'strip',
    label: 'Strip old paint',
    group: 'Hull',
    start: '2026-10-07',
    end: '2026-10-13',
    progress: 1,
    needs: ['haul'],
  },
  {
    id: 'weld',
    label: 'Weld new plates',
    group: 'Hull',
    start: '2026-10-14',
    end: '2026-10-23',
    progress: 0.45,
    needs: ['strip', 'steel'],
  },
  {
    id: 'paint',
    label: 'Paint, three coats',
    group: 'Hull',
    start: '2026-10-26',
    end: '2026-11-04',
    progress: 0,
    needs: ['weld'],
  },
  {
    id: 'steel',
    label: 'Order steel',
    group: 'Engine room',
    start: '2026-10-05',
    end: '2026-10-09',
    progress: 1,
  },
  {
    id: 'engine',
    label: 'Lift out the engine',
    group: 'Engine room',
    start: '2026-10-07',
    end: '2026-10-16',
    progress: 0.7,
    needs: ['haul'],
  },
  {
    id: 'pistons',
    label: 'New pistons',
    group: 'Engine room',
    start: '2026-10-19',
    end: '2026-10-30',
    progress: 0,
    needs: ['engine'],
  },
  {
    id: 'back',
    label: 'Engine back in',
    group: 'Engine room',
    start: '2026-11-02',
    end: '2026-11-06',
    progress: 0,
    needs: ['pistons', 'weld'],
  },
  {
    id: 'permit',
    label: 'Inspection',
    group: 'Back in the water',
    start: '2026-11-09',
    end: '2026-11-10',
    needs: ['paint', 'back'],
  },
  {
    id: 'launch',
    label: 'Launch',
    group: 'Back in the water',
    start: '2026-11-11',
    needs: ['permit'],
  },
]

/** Two thousand tasks in forty yards, the same every time. */
function manyTasks(count: number): GanttTask[] {
  let state = 11
  const next = () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
  const day = (n: number) => new Date(Date.UTC(2026, 0, 5 + n)).toISOString().slice(0, 10)
  let free = 0
  return Array.from({ length: count }, (_, i): GanttTask => {
    const place = i % 50
    const boat = `Boat ${Math.floor(i / 50) + 1}`
    const start = place === 0 ? Math.floor(i / 50) * 9 : free + Math.floor(next() * 2)
    const end = start + 1 + Math.floor(next() * 7)
    free = end + 1
    return {
      id: `t${i}`,
      label: `${boat}, step ${place + 1}`,
      group: boat,
      start: day(start),
      end: day(end),
      progress: end < 287 ? 1 : start < 287 ? 0.5 : 0,
      needs: place > 0 ? [`t${i - 1}`] : [],
    }
  })
}

const sizes = { one: 'one ferry', many: '2,000 tasks' } as const
type Size = keyof typeof sizes

/** Stands in for your server. The inspector comes on the day that was agreed. */
const save = ({ after }: GanttChange) =>
  new Promise<void>((done, fail) => {
    setTimeout(() => (after.id === 'permit' ? fail(new Error('agreed')) : done()), 900)
  })

function GanttDemo() {
  const [size, setSize] = useState<Size>('one')
  const [critical, setCritical] = useState(false)
  const [trouble, setTrouble] = useState('')
  const tasks = useMemo(() => (size === 'one' ? ferry : manyTasks(2000)), [size])
  return (
    <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 32px', alignItems: 'end' }}>
        <SegmentedControl
          label="Plan"
          options={(Object.keys(sizes) as Size[]).map((value) => ({ value, label: sizes[value] }))}
          value={size}
          onValueChange={setSize}
          style={{ width: 300 }}
        />
        <Toggle pressed={critical} onPressedChange={setCritical}>
          what decides the end
        </Toggle>
      </div>
      <Gantt
        key={size}
        label={size === 'one' ? 'Ferry in the yard' : 'Forty boats'}
        defaultTasks={tasks}
        today="2026-10-19"
        critical={critical}
        editable
        onTasksChange={(_, change) => {
          setTrouble('')
          return save(change)
        }}
        onTasksChangeError={(_, { before }) =>
          setTrouble(`${before.label} has a date with the inspector, so it went back.`)
        }
      />
      <p role="status" style={{ margin: 0, minHeight: '1.5em', color: 'var(--dz-quiet)' }}>
        {trouble}
      </p>
    </div>
  )
}

export default {
  title: 'Gantt',
  order: 36.4,
  wide: true,
  note: 'Work over time, and what waits for what. Drag a task, or pick it up with space and use the arrow keys. What now begins too early is marked, and never moved by itself. Try to move the inspection.',
  code: "<Gantt label=\"ferry\" tasks={[{ id: 'haul', label: 'Haul out', start: '2026-10-05', end: '2026-10-06', progress: 1 }, { id: 'paint', label: 'Paint', start: '2026-10-07', end: '2026-10-13', needs: ['haul'] }]} />",
  Demo: GanttDemo,
} satisfies Demo
