import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type HashTableFrame, HashTableView } from '.'

/** Adds up the letters: a is 1, b is 2. Good enough to follow, and bad enough to collide. */
export const hashOf = (word: string) =>
  [...word].reduce((sum, letter) => sum + letter.charCodeAt(0) - 96, 0)

interface Story {
  frames: HashTableFrame[]
  put: (word: string) => void
  find: (word: string) => void
  grow: () => void
  end: (caption: string) => void
}

function startStory(size: number, first: string): Story & { buckets: () => string[][] } {
  let table: string[][] = Array.from({ length: size }, () => [])
  const frames: HashTableFrame[] = []
  const show = (caption: string, more: Partial<HashTableFrame> = {}) => {
    frames.push({ caption, buckets: table.map((chain) => [...chain]), ...more })
  }
  show(first)
  return {
    frames,
    buckets: () => table,
    put: (word) => {
      const hash = hashOf(word)
      const home = hash % table.length
      const chain = table[home] ?? []
      const look = { key: word, hash }
      if (chain.length > 0)
        show(
          `The hash of \`${word}\` is ${hash}, and that leads to bucket ${home} too. But \`${chain[0]}\` is already there: a collision.`,
          { ...look, marks: { active: [chain[0] ?? ''] } },
        )
      chain.push(word)
      show(
        chain.length > 1
          ? `Nothing has to move. Bucket ${home} holds a chain, and \`${word}\` goes to its end.`
          : `The hash of \`${word}\` is ${hash}. There are ${table.length} buckets, and ${hash} divided by ${table.length} leaves ${home}, so it goes in bucket ${home}.`,
        { ...look, marks: { active: [word] } },
      )
    },
    find: (word) => {
      const hash = hashOf(word)
      const home = hash % table.length
      const chain = table[home] ?? []
      for (const [i, name] of chain.entries()) {
        const isIt = name === word
        const where = i === 0 ? `Look for \`${word}\`: straight to bucket ${home}. ` : ''
        show(
          `${where}${i > 0 ? 'Follow the chain. ' : ''}${isIt ? `Here it is, after ${i + 1} ${i > 0 ? 'looks' : 'look'}.` : `The first key there is \`${name}\`, and that is not the one.`}`,
          { key: word, hash, marks: { active: [name] } },
        )
        if (isIt) break
      }
    },
    grow: () => {
      const words = table.flat()
      const size = table.length * 2
      table = Array.from({ length: size }, () => [])
      for (const word of words) table[hashOf(word) % size]?.push(word)
      show(
        `Three keys in ${size / 2} buckets: more would collide more often, so the table grows to ${size}. The same hashes now leave other numbers, so every key is put in again.`,
      )
    },
    end: show,
  }
}

export function chainFrames(): HashTableFrame[] {
  const { frames, put, find, grow, end } = startStory(
    4,
    'A hash turns a key into a number, and the number says which bucket to look in. Here it adds up the letters: a is 1, b is 2. Real ones mix them much better.',
  )
  put('tea')
  put('cup')
  put('bowl')
  find('bowl')
  grow()
  find('bowl')
  end(
    'With enough buckets a chain stays short. Finding a key then takes about one look, however many keys there are.',
  )
  return frames
}

/** One key in every bucket. When it is taken, the next free one is used. */
export function openFrames(): HashTableFrame[] {
  let table: (string | null)[] = Array.from({ length: 4 }, () => null)
  const frames: HashTableFrame[] = []
  const show = (caption: string, more: Partial<HashTableFrame> = {}) => {
    frames.push({ caption, buckets: [...table], ...more })
  }
  /** Buckets from the one that the hash leads to, until `word` or a free one. */
  const walk = (word: string) => {
    const probes = [hashOf(word) % table.length]
    for (;;) {
      const at = probes.at(-1) ?? 0
      if (table[at] === null || table[at] === word || probes.length === table.length) return probes
      probes.push((at + 1) % table.length)
    }
  }
  const put = (word: string) => {
    const [hash, size] = [hashOf(word), table.length]
    const probes = walk(word)
    const [home = 0] = probes
    if (probes.length > 1)
      show(
        `\`${word}\` leads to bucket ${home} as well, and \`${table[home]}\` is already there: a collision. Here every bucket has room for only one key.`,
        { key: word, hash, marks: { active: [table[home] ?? ''] } },
      )
    table[probes.at(-1) ?? 0] = word
    show(
      probes.length > 1
        ? `So look at the next ones, until one is free: bucket ${probes.at(-1)}.`
        : `The hash of \`${word}\` is ${hash}, and ${hash} divided by ${size} leaves ${home}. Bucket ${home} is free, so \`${word}\` goes in.`,
      {
        key: word,
        hash,
        marks: { active: [word] },
        ...(probes.length > 1 ? { probes } : {}),
      },
    )
  }

  show(
    'The same keys and the same hash, but without chains. All keys stand in the table itself. This is called open addressing.',
  )
  put('tea')
  put('cup')
  put('bowl')
  const found = walk('bowl')
  show(
    `To find \`bowl\`, walk the same way: from bucket ${found[0]} on, until it is there. A free bucket on the way would mean that it is not in the table.`,
    { key: 'bowl', hash: hashOf('bowl'), probes: found, marks: { active: ['bowl'] } },
  )
  const words = table.filter((word) => word !== null)
  table = Array.from({ length: 8 }, () => null)
  for (const word of words) table[walk(word).at(-1) ?? 0] = word
  show(
    'The fuller the table, the longer these walks. So it grows long before it is full, here at three of four, and every key is put in again.',
  )
  show('Now `bowl` is where its hash leads, and one look is enough.', {
    key: 'bowl',
    hash: hashOf('bowl'),
    marks: { active: ['bowl'] },
  })
  return frames
}

const stories = { chains: chainFrames(), open: openFrames() }

function HashTableViewDemo() {
  const [kind, setKind] = useState<keyof typeof stories>('chains')
  const frames = stories[kind]
  return (
    <div style={{ width: '100%', display: 'grid', gap: 28 }}>
      <SegmentedControl
        label="when two keys meet"
        value={kind}
        onValueChange={setKind}
        options={[
          { value: 'chains', label: 'a chain' },
          { value: 'open', label: 'the next free one' },
        ]}
      />
      <Player key={kind} label="A hash table" frames={frames}>
        <HashTableView label="Hash table" frames={frames} />
      </Player>
    </div>
  )
}

export default {
  title: 'HashTableView',
  order: 116.3,
  wide: true,
  note: 'A hash leads a key to its bucket. Chains or open addressing, and a table that grows while its keys move to their new places.',
  code: `<HashTableView
  label="Hash table"
  frames={[
    { caption: '26 divided by 4 leaves 2.', buckets: [null, null, 'tea', null], key: 'tea', hash: 26 },
    { caption: 'A chain.', buckets: [['cup', 'bowl'], null, 'tea', null], key: 'bowl', hash: 52 },
  ]}
/>`,
  Demo: HashTableViewDemo,
} satisfies Demo
