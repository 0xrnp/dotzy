import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type BloomFilterFrame, BloomFilterView } from '.'

export const story: BloomFilterFrame[] = [
  {
    caption:
      'Sixteen bits, all 0. A database keeps such a row in memory, so that it does not have to read the disk for what is not there.',
    added: [],
  },
  {
    caption:
      'Add `bee`. Three hash functions give it three places, and those go to 1. The word itself is not kept.',
    added: [],
    add: 'bee',
  },
  { caption: 'Add `fox` in the same way.', added: ['bee'], add: 'fox' },
  { caption: 'And `yak`.', added: ['bee', 'fox'], add: 'yak' },
  {
    caption:
      'Is `deer` in? One of its places is 0. If it had been added, that place would be 1. So the answer is a certain no.',
    added: ['bee', 'fox', 'yak'],
    ask: 'deer',
  },
  {
    caption: 'Is `fox` in? All its places are 1, so perhaps. Now it is worth reading the disk.',
    added: ['bee', 'fox', 'yak'],
    ask: 'fox',
  },
  {
    caption:
      'Is `elk` in? All its places are 1 as well, but `bee` and `yak` turned them on. Nobody ever added `elk`. That is why the answer is only ever perhaps.',
    added: ['bee', 'fox', 'yak'],
    ask: 'elk',
  },
]

function BloomFilterViewDemo() {
  const [bits, setBits] = useState('16')
  return (
    <div
      style={{
        display: 'grid',
        gap: 56,
        width: '100%',
        alignItems: 'start',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
      }}
    >
      <Player frames={story} label="Certainly not, or perhaps">
        <BloomFilterView label="A Bloom filter, played" frames={story} />
      </Player>
      <div style={{ display: 'grid', gap: 24 }}>
        <div style={{ maxWidth: 320 }}>
          <SegmentedControl
            label="bits"
            options={['16', '24', '32'].map((value) => ({ value, label: value }))}
            value={bits}
            onValueChange={setBits}
          />
        </div>
        <BloomFilterView
          label="A Bloom filter to try"
          bits={Number(bits)}
          defaultAdded={['bee', 'fox', 'yak']}
        />
      </div>
    </div>
  )
}

export default {
  title: 'BloomFilterView',
  order: 116.35,
  wide: true,
  note: 'A few bits that remember many words, and answer "certainly not" or "perhaps". Ask for elk, which nobody added.',
  code: `<BloomFilterView
  label="Bloom filter"
  bits={16}
  hashes={3}
  defaultAdded={['bee', 'fox', 'yak']}
/>`,
  Demo: BloomFilterViewDemo,
} satisfies Demo
