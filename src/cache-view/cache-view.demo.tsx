import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type CacheFrame, CacheView } from '.'

export const rules = ['LRU', 'LFU', 'FIFO'] as const
export type Rule = (typeof rules)[number]

interface Kept {
  page: string
  /** When it came, when it was used last, and how often. */
  came: number
  used: number
  times: number
}

const RULES: Record<Rule, { order: (a: Kept, b: Kept) => number; name: string; why: string }> = {
  LRU: {
    order: (a, b) => b.used - a.used,
    name: 'LRU, least recently used, stands for: the one that nobody has asked for the longest time leaves',
    why: 'because nobody asked for it for the longest time',
  },
  LFU: {
    order: (a, b) => b.times - a.times || b.came - a.came,
    name: 'LFU, least frequently used, stands for: the one that was asked for the fewest times leaves',
    why: 'because it was asked for the fewest times',
  },
  FIFO: {
    order: (a, b) => b.came - a.came,
    name: 'FIFO, first in, first out, stands for: the one that came first leaves, however often it is used',
    why: 'because it came first',
  },
}
const HISTORY = ['tea', 'cup', 'cup', 'pot', 'tea']
const REQUESTS = ['jar', 'tea', 'cup']

/** The same requests to the same small cache. Only the rule that says what leaves is different. */
export function cacheFrames(rule: Rule, history = HISTORY, requests = REQUESTS, room = 3) {
  const { order, name, why } = RULES[rule]
  const kept = new Map<string, Kept>()
  const frames: CacheFrame[] = []
  let now = 0
  /** Returns what had to leave. */
  const use = (page: string): string | undefined => {
    now++
    const one = kept.get(page)
    if (one) {
      one.used = now
      one.times++
      return
    }
    const last = [...kept.values()].sort(order).at(-1)
    const leaves = kept.size >= room ? last?.page : undefined
    if (leaves) kept.delete(leaves)
    kept.set(page, { page, came: now, used: now, times: 1 })
    return leaves
  }
  const show = (caption: string, more: Partial<CacheFrame> = {}) => {
    const all = [...kept.values()].sort(order)
    const last = all.length === room ? all.at(-1)?.page : undefined
    const notes = all.map(({ page, times }) => [
      page,
      [
        ...(rule === 'LFU' ? [`asked ${times}×`] : []),
        ...(page === last ? ['leaves next'] : []),
      ].join(', '),
    ])
    frames.push({
      caption,
      slots: Array.from({ length: room }, (_, i) => all[i]?.page ?? null),
      notes: Object.fromEntries(notes),
      ...more,
    })
  }

  for (const page of history) use(page)
  show(
    `This cache has room for ${room} pages of a shop. So far people opened ${history.join(', ')}. ${name}.`,
  )
  let hits = 0
  for (const asks of requests) {
    if (kept.has(asks)) {
      hits++
      use(asks)
      show(
        `Now someone opens ${asks}. It is in the cache, so the answer is there at once: a hit.`,
        {
          asks,
          result: 'hit',
        },
      )
      continue
    }
    show(
      `Now someone opens ${asks}. It is not in the cache: a miss. The database has it, but takes 80 times as long.`,
      { asks, result: 'miss' },
    )
    const leaves = use(asks)
    show(
      leaves
        ? `The answer is kept for the next time. For that ${leaves} has to leave, ${why}.`
        : 'The answer is kept for the next time.',
      { asks, result: 'loaded' },
    )
  }
  show(
    `${hits} of ${requests.length} were hits. No rule is the best one for everything: that depends on what people ask for next. Try the others with the same pages.`,
  )
  return frames
}

const stories = { LRU: cacheFrames('LRU'), LFU: cacheFrames('LFU'), FIFO: cacheFrames('FIFO') }

function CacheViewDemo() {
  const [rule, setRule] = useState<Rule>('LRU')
  const frames = stories[rule]
  return (
    <div style={{ width: '100%', display: 'grid', gap: 28 }}>
      <SegmentedControl
        label="who has to leave"
        value={rule}
        onValueChange={setRule}
        options={rules.map((value) => ({ value, label: value }))}
      />
      <Player key={rule} label="A cache for the pages of a shop" frames={frames}>
        <CacheView
          label={`Cache with the rule ${rule}`}
          words={{ app: 'shop' }}
          times={{ cache: '1 ms', store: '80 ms' }}
          frames={frames}
        />
      </Player>
    </div>
  )
}

export default {
  title: 'CacheView',
  order: 116.2,
  wide: true,
  note: 'A small, fast cache in front of a slow store. A hit is answered from its place, a miss takes the long way, and what has to leave falls out.',
  code: `<CacheView
  label="Cache"
  times={{ cache: '1 ms', store: '80 ms' }}
  frames={[
    { caption: 'Not here.', slots: ['tea', 'cup'], asks: 'pot', result: 'miss' },
    { caption: 'Cup leaves.', slots: ['pot', 'tea'], asks: 'pot', result: 'loaded' },
    { caption: 'At once.', slots: ['tea', 'pot'], asks: 'tea', result: 'hit' },
  ]}
/>`,
  Demo: CacheViewDemo,
} satisfies Demo
