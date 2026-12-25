import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Signal } from '../engine'
import { SegmentedControl } from '../toggle'
import { DotMap, type DotMapPlace, type DotMapRoute } from '.'

const cities: DotMapPlace[] = [
  { id: 'bbi', label: 'Bhubaneswar', at: [20.3, 85.8] },
  { id: 'lis', label: 'Lisbon', at: [38.7, -9.1] },
  { id: 'osa', label: 'Osaka', at: [34.7, 135.5] },
  { id: 'akl', label: 'Auckland', at: [-36.8, 174.8] },
  { id: 'tor', label: 'Toronto', at: [43.7, -79.4] },
  { id: 'gru', label: 'São Paulo', at: [-23.5, -46.6] },
  { id: 'nbo', label: 'Nairobi', at: [-1.3, 36.8] },
]
const cables: DotMapRoute[] = [
  { from: 'lis', to: 'bbi' },
  { from: 'bbi', to: 'osa' },
  { from: 'osa', to: 'akl' },
  { from: 'lis', to: 'tor' },
  { from: 'lis', to: 'gru' },
  { from: 'nbo', to: 'bbi' },
]

const trains: DotMapPlace[] = [
  { id: 'del', label: 'Delhi', at: [28.6, 77.2], signal: 'live' },
  { id: 'bom', label: 'Mumbai', at: [19.1, 72.9], signal: 'live' },
  { id: 'bbi', label: 'Bhubaneswar', at: [20.3, 85.8], signal: 'live' },
  { id: 'maa', label: 'Chennai', at: [13.1, 80.3], signal: 'live' },
  { id: 'ccu', label: 'Kolkata', at: [22.6, 88.4], signal: 'strained' },
  { id: 'cmb', label: 'Colombo', at: [6.9, 79.9], signal: 'open' },
]
const tracks: DotMapRoute[] = [
  { from: 'del', to: 'bom', signal: 'live' },
  { from: 'del', to: 'ccu', signal: 'strained' },
  { from: 'ccu', to: 'bbi', signal: 'live' },
  { from: 'bbi', to: 'maa', signal: 'live' },
  { from: 'bom', to: 'maa', signal: 'live' },
]

const colors = ['theme', 'good'] as const

function DotMapDemo() {
  const [cut, setCut] = useState<ReadonlySet<string>>(new Set())
  const [color, setColor] = useState<(typeof colors)[number]>('theme')
  const tone = color === 'theme' ? undefined : color
  const press = (id: string) =>
    setCut((old) => {
      const next = new Set(old)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const signalOf = (id: string): Signal => (cut.has(id) ? 'failed' : 'live')
  const down = cities.filter(({ id }) => cut.has(id)).map(({ label }) => label)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 28, width: '100%' }}>
      <p role="status" style={{ margin: 0 }}>
        {down.length > 0
          ? `Off the network: ${down.join(', ')}. Press again to repair.`
          : 'Every city is on the network. Press one to cut its cables.'}
      </p>
      <DotMap
        label="Cables between seven cities"
        color={tone}
        places={cities.map((city) => ({ ...city, signal: signalOf(city.id) }))}
        routes={cables.map((cable) => ({
          ...cable,
          signal: cut.has(cable.from) || cut.has(cable.to) ? 'failed' : 'live',
        }))}
        onPlacePress={press}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px 64px', alignItems: 'end' }}>
        <DotMap
          label="Trains in India today"
          color={tone}
          region={[5, 66, 37, 99]}
          places={trains}
          routes={tracks}
          style={{ flex: '1 1 300px', maxWidth: 520 }}
        />
        <SegmentedControl
          label="colour of what works"
          options={colors.map((value) => ({ value, label: value }))}
          value={color}
          onValueChange={setColor}
          style={{ flex: '0 1 300px' }}
        />
      </div>
    </div>
  )
}

export default {
  title: 'DotMap',
  order: 142,
  wide: true,
  note: 'The world in dots, or a part of it, with places and the wires between them. What works flows and sends out a ring. Names push the land aside.',
  code: "<DotMap label=\"offices\" places={[{ id: 'bbi', label: 'Bhubaneswar', at: [20.3, 85.8] }]} routes={[{ from: 'bbi', to: 'lis', signal: 'live' }]} />",
  Demo: DotMapDemo,
} satisfies Demo
