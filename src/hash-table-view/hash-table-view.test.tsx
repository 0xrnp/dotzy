import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import type { Sizes } from '../picture/stage'
import { type HashTableFrame, HashTableView, type HashTableViewProps } from '.'
import { chainFrames, hashOf, openFrames } from './hash-table-view.demo'
import {
  arrangeHash,
  bucketKey,
  chainKey,
  HASH,
  type HashShape,
  HEAD,
  hopKey,
  itemKey,
  KEY,
  ROOM,
} from './layout'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const frame = (more: Partial<HashTableFrame>): HashTableFrame => ({
  caption: '',
  buckets: [null, null, null, null],
  ...more,
})
const view = (frames: HashTableFrame[], more: Partial<HashTableViewProps> = {}) => (
  <HashTableView label="Table" frames={frames} {...more} />
)
const signals = (one: HashTableFrame) => {
  const show = vi.spyOn(Wire.prototype, 'show')
  const { unmount, container } = render(view([one]))
  const past = [...container.querySelectorAll('[data-past]')].map((head) =>
    head.getAttribute('data-head'),
  )
  const found = show.mock.calls.map(([signal]) => signal)
  show.mockRestore()
  unmount()
  return { found, past }
}

afterEach(() => vi.restoreAllMocks())

describe('HashTableView', () => {
  it('says where the hash leads and what is in every bucket', () => {
    render(
      view([
        frame({
          buckets: [['a', 'b'], null, 'c', []],
          key: 'b',
          hash: 52,
          marks: { active: ['b'], muted: ['a'] },
        }),
      ]),
    )
    expect(read()).toEqual([
      'b: 52 mod 4 = 0',
      '3 keys in 4 buckets',
      'bucket 0: a, ruled out; b, active',
      'bucket 1: empty',
      'bucket 2: c',
      'bucket 3: empty',
    ])
  })

  it('finds the bucket of a negative hash, and says what was looked at after it', () => {
    const { rerender } = render(view([frame({ key: 'k', hash: -1 })]))
    expect(read()[0]).toBe('k: -1 mod 4 = 3')
    rerender(view([frame({ key: 'k', hash: 7, probes: [3, 0, 1], buckets: [1, 'k', null, 2] })]))
    expect(read().slice(0, 3)).toEqual([
      'k: 7 mod 4 = 3',
      'looked at 3, 0, 1',
      '3 keys in 4 buckets',
    ])
  })

  it('lights the way to the key, also through a chain and from bucket to bucket', () => {
    const chain = signals(
      frame({ buckets: [['a', 'b', 'c', 'd'], null], key: 'c', hash: 2, marks: { active: ['c'] } }),
    )
    expect(chain.found).toEqual(['lit', 'lit', 'live', 'lit'])
    expect(chain.past).toEqual(['chain b'])
    const open = signals(
      frame({ buckets: ['a', 'b', 'c', null], key: 'c', hash: 4, probes: [0, 1, 2] }),
    )
    expect(open.found).toEqual(['lit', 'lit', 'lit'])
    expect(open.past).toEqual(['hash', 'hop 0'])
    expect(signals(frame({ key: 'c' })).found).toEqual([])
  })

  it('brings in a key that is new, and nothing when a key only moves', () => {
    const sent: string[] = []
    Object.assign(Element.prototype, {
      animate(this: Element) {
        sent.push(this.textContent ?? '')
      },
    })
    const story = [
      frame({}),
      frame({ buckets: [null, null, 'tea', null], key: 'tea', hash: 26 }),
      frame({ buckets: [null, null, null, null, 'tea'], key: 'tea' }),
    ]
    const { rerender } = render(view(story))
    rerender(view(story, { step: 1 }))
    expect(sent).toEqual(['tea'])
    rerender(view(story, { step: 2 }))
    expect(sent).toEqual(['tea'])
    Reflect.deleteProperty(Element.prototype, 'animate')
  })

  it('warns about what a page gets wrong, and draws what is left', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container, rerender } = render(
      view([
        frame({ buckets: ['a', 'a'], key: 'a', hash: 1.5, probes: [0, 9], marks: { done: ['x'] } }),
        frame({ buckets: [], key: 'a', hash: Number.NaN }),
      ]),
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'HashTableView: frame 0: there is more than one "a", so give each an id of its own.',
      'HashTableView: frame 0: in `marks`, key "x" does not exist.',
      'HashTableView: frame 0: in `probes`, there is no bucket 9.',
      'HashTableView: frame 0: `hash` is 1.5, but only a whole number leads to a bucket.',
      'HashTableView: frame 1: `hash` is NaN, but only a whole number leads to a bucket.',
    ])
    expect(read()).toContain('bucket 1: a')
    rerender(view([frame({ buckets: [], key: 'a', hash: 3 })]))
    expect(read()).toEqual(['a', '0 keys in 0 buckets'])
    rerender(view([]))
    expect(container.innerHTML).toBe('')
  })

  it('draws only some of a very large table', () => {
    const buckets = Array.from({ length: 4096 }, (_, i) => (i % 2 ? i : null))
    const { container } = render(view([frame({ buckets, key: 'k', hash: 4000 })]))
    expect(container.querySelectorAll('.dz-hash-bucket')).toHaveLength(32)
    expect(read()[1]).toBe('2048 keys in 4096 buckets')
    expect(read().at(-1)).toBe('4064 more buckets')
  })

  it('has the right sum and the right words also for buckets that are not drawn', () => {
    const buckets = Array.from({ length: 64 }, () => null)
    const at = (more: Partial<HashTableFrame>) => {
      const { container, unmount } = render(view([frame({ buckets, key: 'k', ...more })]))
      const heads = [...container.querySelectorAll('[data-head]')].map((head) =>
        head.getAttribute('data-head'),
      )
      const sum = container.querySelector('.dz-hash-sum')?.textContent
      const found = { text: read().slice(0, 2), heads, sum }
      unmount()
      return found
    }
    const around = at({ hash: 63, probes: [63, 0, 1] })
    expect(around.text).toEqual(['k: 63 mod 64 = 63', 'looked at 63, 0, 1'])
    // From 63 nothing can be drawn, and from 0 to 1 it can.
    expect(around.heads).toEqual(['hop 1'])
    expect(at({ hash: 31, probes: [31, 32, 33] }).heads).toEqual(['hash'])
    const far = at({ hash: 40 })
    expect(far.text[0]).toBe('k: 40 mod 64 = 40')
    expect(far.heads).toEqual([])
    // Without a wire to stand on, the sum has a place of its own.
    expect(far.sum).toBe('40 mod 64 = 40')
    expect(around.sum).toBe('63 mod 64 = 63')
    expect(at({ hash: 31 }).sum).toBeUndefined()
  })
})

describe('arrangeHash', () => {
  const sizes: Sizes = {
    label: () => ({ width: 120, height: 22 }),
    node: (id) => {
      if (id === ROOM) return { width: 120, height: 22 }
      if (id === HEAD) return { width: 160, height: 22 }
      return { width: id.startsWith('bucket') ? 100 : 70, height: 34 }
    },
  }
  const shape: HashShape = {
    buckets: [['a', 'b'], [], ['c'], []],
    probes: [3, 0],
    most: { buckets: 8, chain: 2, hops: true },
  }

  it('puts the table beside the key with room, and below it without', () => {
    for (const room of [1200, 340]) {
      const { nodes, paths, labels, width, height } = arrangeHash(shape, sizes, room)
      expect(width).toBeLessThanOrEqual(room)
      const [key, bucket] = [nodes.get(KEY) ?? [0, 0], nodes.get(bucketKey(0)) ?? [0, 0]]
      if (room === 1200) expect(key[0] + 35).toBeLessThan(bucket[0] - 50 - 120)
      else expect(key[1] + 17).toBeLessThan(bucket[1] - 17)
      for (const path of paths.values())
        for (const [x, y] of path) {
          expect(x).toBeGreaterThanOrEqual(0)
          expect(x).toBeLessThanOrEqual(width)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(y).toBeLessThanOrEqual(height)
        }
      // Each wire ends at the bucket or key that it leads to.
      const rowOf = (id: string) => nodes.get(id)?.[1] ?? Number.NaN
      expect(paths.get(HASH)?.at(-1)?.[1]).toBeCloseTo(rowOf(bucketKey(3)))
      expect(Math.abs((paths.get(hopKey(0))?.at(-1)?.[1] ?? 0) - rowOf(bucketKey(0)))).toBeLessThan(
        6,
      )
      expect(paths.get(chainKey('b'))?.at(-1)?.[1]).toBe(rowOf(itemKey('b')))
      expect((labels?.get(HASH)?.[0] ?? 0) + 60).toBeLessThanOrEqual(width)
    }
  })

  it('draws no wire to a bucket that is not there', () => {
    const { paths } = arrangeHash({ ...shape, probes: [9, 0, 1, 9] }, sizes, 900)
    expect([...paths.keys()]).toEqual([chainKey('b'), hopKey(1)])
  })

  it('keeps its size when the table grows', () => {
    const grown = { ...shape, buckets: Array.from({ length: 8 }, () => []), probes: [] }
    const [small, large] = [shape, grown].map((one) => arrangeHash(one, sizes, 900))
    expect([small?.width, small?.height]).toEqual([large?.width, large?.height])
    expect(small?.nodes.get(bucketKey(2))).toEqual(large?.nodes.get(bucketKey(2)))
  })
})

describe('the stories of the demo', () => {
  const keysOf = ({ buckets }: HashTableFrame) =>
    buckets.flat().filter((key): key is string => typeof key === 'string')

  it('adds up letters', () => {
    expect(hashOf('tea')).toBe(20 + 5 + 1)
  })

  it.each([
    ['chains', chainFrames()],
    ['open addressing', openFrames()],
  ])('%s: loses no key, and every hash is right', (_, frames) => {
    frames.forEach((one, i) => {
      const before = frames[i - 1]
      if (before) for (const key of keysOf(before)) expect(keysOf(one)).toContain(key)
      if (one.key !== undefined) expect(one.hash).toBe(hashOf(String(one.key)))
    })
    expect(frames.some(({ buckets }) => buckets.length === 8)).toBe(true)
  })

  it('has every key in its own chain', () => {
    for (const { buckets } of chainFrames())
      buckets.forEach((chain, at) => {
        for (const key of [chain ?? []].flat())
          expect(hashOf(String(key)) % buckets.length).toBe(at)
      })
  })

  it('has no free bucket between the hash of a key and its place', () => {
    for (const { buckets, probes, key } of openFrames()) {
      buckets.forEach((name, at) => {
        if (typeof name !== 'string') return
        for (let i = hashOf(name) % buckets.length; i !== at; i = (i + 1) % buckets.length)
          expect(buckets[i]).not.toBeNull()
      })
      if (probes) expect(buckets[probes.at(-1) ?? 0]).toBe(key)
    }
  })
})
