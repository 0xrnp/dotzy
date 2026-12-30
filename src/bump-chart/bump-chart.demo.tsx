import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { BumpChart } from '.'

const weeks = ['week 1', 'week 2', 'week 3', 'week 4', 'week 5', 'week 6', 'week 7', 'week 8']
/** Points of a chess club after every week. Two have the same number in week 3. */
const points = [
  { label: 'Rooks', values: [3, 6, 7, 10, 13, 14, 17, 20] },
  { label: 'Night Owls', values: [1, 4, 7, 9, 10, 13, 16, 17] },
  { label: 'Harbour', values: [4, 5, 6, 7, 11, 15, 18, 21] },
  { label: 'Old Library', values: [2, 3, 4, null, null, 12, 14, 18] },
  { label: 'Seven Hills', values: [0, 1, 5, 8, 9, 10, 11, 12] },
  { label: 'Tram Depot', values: [2.5, 2.5, 3, 6, 7, 8, null, null] },
]

const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const years = Array.from({ length: 10 }, (_, i) => new Date(2016 + i, 0, 1))
const languages = [
  'Alder',
  'Birch',
  'Cedar',
  'Dogwood',
  'Elm',
  'Fir',
  'Ginkgo',
  'Hazel',
  'Ironwood',
  'Juniper',
  'Larch',
  'Maple',
  'Oak',
  'Pine',
  'Rowan',
  'Spruce',
].map((label, i) => ({
  label,
  values: years.map(
    (_, year) => 100 - i * 5 + (noise(i * 7) - 0.5) * 12 * year + noise(i + year * 31) * 9,
  ),
}))

const views = ['by points', 'the first three', 'loading', 'empty'] as const

function League() {
  const [view, setView] = useState<(typeof views)[number]>('by points')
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
      <BumpChart
        label="places in the chess league"
        moments={weeks}
        rows={none ? [] : points}
        top={view === 'the first three' ? 3 : undefined}
        labels={{ value: 'points' }}
        loading={view === 'loading'}
        emptyText="the first week is not over yet"
      />
    </div>
  )
}

export default {
  title: 'BumpChart',
  order: 42.37,
  wide: true,
  note: 'Who was first, and who came after. Give it values and it works out the places, or give it the places. Point at a line to follow it, or use the arrow keys: up and down from line to line, left and right along one.',
  code: `<BumpChart label="places in the league" moments={['week 1', 'week 2', 'week 3']} rows={[
  { label: 'Rooks', values: [3, 6, 7] },
  { label: 'Harbour', values: [4, 5, 9] },
  { label: 'Old Library', values: [2, null, 8] },
]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <League />
      <BumpChart
        label="most used of 16 invented languages, by year"
        moments={years}
        formatX={(year) => (year instanceof Date ? String(year.getFullYear()) : String(year))}
        format={(value) => `${value.toFixed(1)} points`}
        rows={languages}
      />
    </div>
  ),
} satisfies Demo
