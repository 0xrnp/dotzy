import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { HashRing, type HashRingFrame, type RingKey, type RingServer } from '.'

/** Placed by hand, so that the lesson is tidy. The first place counts until there are virtual nodes. */
export const placed: RingServer[] = [
  { id: 'A', at: [20, 110, 205, 290] },
  { id: 'B', at: 140 },
  { id: 'C', at: [260, 60, 150, 350] },
  { id: 'D', at: [325, 85, 180, 230] },
]
export const fruit: RingKey[] = [
  { id: 'apple', at: 0 },
  { id: 'plum', at: 45 },
  { id: 'fig', at: 72 },
  { id: 'lime', at: 98 },
  { id: 'pear', at: 122 },
  { id: 'kiwi', at: 165 },
  { id: 'melon', at: 190 },
  { id: 'date', at: 215 },
  { id: 'grape', at: 238 },
  { id: 'mango', at: 282 },
  { id: 'peach', at: 304 },
  { id: 'berry', at: 342 },
]

export const story: HashRingFrame[] = [
  {
    caption:
      'Three servers share twelve keys. `hash mod 3` could say who has which, but with a fourth server it would be `mod 4`, and most keys would have to move.',
    servers: ['A', 'B', 'C'],
  },
  {
    caption:
      'So a hash puts the servers and the keys on one ring. From a key, go clockwise. The first server on the way has it: `plum` is on B.',
    servers: ['A', 'B', 'C'],
    marks: { active: ['plum'] },
  },
  {
    caption:
      '`D` comes in between C and A. It takes only the keys that now meet it first. All others stay where they are.',
    servers: ['A', 'B', 'C', 'D'],
  },
  {
    caption: '`B` fails. Its keys cannot be reached.',
    servers: ['A', 'B', 'C', 'D'],
    marks: { wrong: ['B'] },
  },
  {
    caption:
      'Without `B` its keys go on to the next server, which is C. Again no other key moves. But C now has most of them.',
    servers: ['A', 'C', 'D'],
  },
  {
    caption:
      'Virtual nodes help with that. Each server now stands in four places, so everyone gets many small pieces of the ring, and about as many keys.',
    servers: ['A', 'C', 'D'],
    virtualNodes: 4,
  },
  {
    caption: 'When `C` fails now, its keys do not all go to one server. The others share them.',
    servers: ['A', 'D'],
    virtualNodes: 4,
  },
]

const caches: RingServer[] = ['oslo', 'lima', 'cairo', 'quito'].map((id) => ({ id }))
const users: RingKey[] = Array.from({ length: 20 }, (_, i) => ({ id: `user ${i + 1}` }))

function HashRingDemo() {
  const [places, setPlaces] = useState('1')
  return (
    <div style={{ display: 'grid', gap: 64, width: '100%' }}>
      <Player frames={story} label="Consistent hashing">
        <HashRing
          label="Keys and the servers that have them"
          servers={placed}
          keys={fruit}
          frames={story}
        />
      </Player>
      <div style={{ display: 'grid', gap: 24 }}>
        <div style={{ maxWidth: 420 }}>
          <SegmentedControl
            label="places of each server"
            options={['1', '2', '4', '8'].map((value) => ({ value, label: value }))}
            value={places}
            onValueChange={setPlaces}
          />
        </div>
        <HashRing
          label="Twenty users on some caches"
          servers={caches}
          keys={users}
          defaultRunning={['oslo', 'lima', 'cairo']}
          virtualNodes={Number(places)}
        />
      </div>
    </div>
  )
}

export default {
  title: 'HashRing',
  order: 116.6,
  wide: true,
  note: 'Consistent hashing. A key belongs to the next server clockwise, so when a server comes or goes only a few keys move.',
  code: `<HashRing
  label="Caches"
  servers={[{ id: 'A' }, { id: 'B' }, { id: 'C' }]}
  keys={[{ id: 'tea' }, { id: 'milk' }, { id: 'rice' }]}
  virtualNodes={4}
/>`,
  Demo: HashRingDemo,
} satisfies Demo
