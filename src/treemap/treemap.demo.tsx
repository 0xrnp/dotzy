import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Treemap, type TreemapPart } from '.'

const file = (label: string, value: number): TreemapPart => ({ key: label, label, value })
const folder = (label: string, parts: TreemapPart[]): TreemapPart => ({ key: label, label, parts })

const disk = [
  folder('photos', [
    folder('mountains', [
      file('first snow', 4100),
      file('the long walk', 2300),
      file('hut', 900),
      file('train', 420),
    ]),
    folder('garden', [file('spring', 2600), file('summer', 1900), file('bees', 760)]),
    folder('family', [file('birthday', 2200), file('the lake', 1300)]),
    file('old scans', 1100),
  ]),
  folder('videos', [
    file('concert in the park', 6200),
    file('how to bake bread', 2400),
    file('talk', 1500),
  ]),
  folder('music', [
    file('piano', 1900),
    file('records', 1700),
    file('radio plays', 900),
    file('own songs', 400),
  ]),
  folder('work', [
    file('maps', 1200),
    file('reports', 620),
    file('letters', 210),
    file('tables', 160),
    file('notes', 90),
  ]),
  file('backup of the old computer', 3300),
  file('books', 800),
  file('letters', 120),
]
const megabytes = (value: number) =>
  value >= 1000 ? `${(value / 1000).toFixed(1)} GB` : `${Math.round(value)} MB`

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const many = Array.from({ length: 2000 }, (_, i) => file(`shop ${i + 1}`, 20 + 900 * noise(i) ** 6))

const views = ['folders', 'after tidying up', '2,000 parts', 'loading', 'empty'] as const

function Disk() {
  const [view, setView] = useState<(typeof views)[number]>('folders')
  const none = view === 'loading' || view === 'empty'
  const tidy = disk.filter(({ key }) => key !== 'backup of the old computer' && key !== 'music')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Treemap
        label={view === '2,000 parts' ? 'sales of 2,000 shops' : 'what fills the disk'}
        parts={none ? [] : view === '2,000 parts' ? many : view === 'folders' ? disk : tidy}
        format={view === '2,000 parts' ? undefined : megabytes}
        loading={view === 'loading'}
        emptyText="the disk is empty"
      />
    </div>
  )
}

export default {
  title: 'Treemap',
  order: 42.6,
  wide: true,
  note: 'Press a part that has parts of its own to go in. The way back stands above it, and Escape leads there too.',
  code: `<Treemap label="what fills the disk"
  parts={[
    { key: 'photos', label: 'photos', parts: [{ key: 'garden', label: 'garden', value: 52 }] },
    { key: 'books', label: 'books', value: 8 },
  ]} />`,
  Demo: Disk,
} satisfies Demo
