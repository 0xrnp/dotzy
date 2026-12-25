import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Sankey } from '.'

const nodes = [
  { id: 'search', label: 'search' },
  { id: 'letter', label: 'our letter' },
  { id: 'friends', label: 'friends' },
  { id: 'shop', label: 'shop' },
  { id: 'blog', label: 'blog' },
  { id: 'basket', label: 'basket' },
  { id: 'paid', label: 'paid' },
  { id: 'left', label: 'left' },
]
const link = (from: string, to: string, value: number) => ({ from, to, value })
const week = [
  link('search', 'shop', 2100),
  link('search', 'blog', 1700),
  link('letter', 'shop', 1300),
  link('friends', 'blog', 600),
  link('friends', 'shop', 500),
  link('blog', 'shop', 900),
  link('blog', 'left', 1400),
  link('shop', 'basket', 2500),
  link('shop', 'left', 2300),
  link('basket', 'paid', 1800),
  link('basket', 'left', 700),
]
const sale = week.map(({ from, to, value }) =>
  link(from, to, from === 'letter' ? 3100 : to === 'basket' ? 4200 : to === 'paid' ? 3500 : value),
)
const weeks = { 'usual week': week, 'week of the sale': sale, loading: [], empty: [] }
type Week = keyof typeof weeks

function Visitors() {
  const [view, setView] = useState<Week>('usual week')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={(Object.keys(weeks) as Week[]).map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Sankey
        label="where visitors come from, and where they go"
        nodes={nodes}
        links={weeks[view]}
        live
        loading={view === 'loading'}
        emptyText="nobody came yet"
      />
    </div>
  )
}

export default {
  title: 'Sankey',
  order: 42.7,
  wide: true,
  note: 'Every flow is a bundle of wires, and more wires are more. Point at a name or a flow to light what belongs to it.',
  code: `<Sankey label="visitors" live links={[
  { from: 'search', to: 'shop', value: 2100 },
  { from: 'letter', to: 'shop', value: 1300 },
  { from: 'shop', to: 'paid', value: 1800 },
]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Visitors />
      <Sankey
        label="parcels in a day, and those that come back"
        nodes={[
          { id: 'north', label: 'north', color: 'series3' },
          { id: 'south', label: 'south', color: 'series4' },
          { id: 'depot', label: 'depot', color: 'series2' },
        ]}
        links={[
          { from: 'north', to: 'depot', value: 320 },
          { from: 'south', to: 'depot', value: 210 },
          { from: 'depot', to: 'town', value: 390 },
          { from: 'depot', to: 'villages', value: 140 },
          { from: 'villages', to: 'depot', value: 40, signal: 'strained' },
        ]}
      />
    </div>
  ),
} satisfies Demo
