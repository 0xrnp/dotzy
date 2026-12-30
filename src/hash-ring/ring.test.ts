import { describe, expect, it } from 'vitest'
import { clockwise, movedKeys, ownersOf, type RingKey, readCount, readRing, spotsOf } from './ring'

const ids = (names: string) => names.split(' ').map((id) => ({ id }))
const servers = [
  { id: 'A', at: 0 },
  { id: 'B', at: 120 },
  { id: 'C', at: 240 },
]
const keys: RingKey[] = [
  { id: 'at-b', at: 120 },
  { id: 'after-b', at: 121 },
  { id: 'after-c', at: 250 },
  { id: 'round', at: 730 },
  { id: 'back', at: -10 },
]
const whose = (ring: { servers: typeof servers }, count = 1) =>
  Object.fromEntries(
    [...ownersOf({ ...ring, keys }, count)].map(([key, { server }]) => [key, server]),
  )

describe('ownersOf', () => {
  it('gives a key to the next server clockwise, past the top as well', () => {
    expect(whose({ servers })).toEqual({
      'at-b': 'B',
      'after-b': 'C',
      'after-c': 'A',
      round: 'B',
      back: 'A',
    })
    expect(whose({ servers: servers.slice(1, 2) })['after-b']).toBe('B')
    expect(whose({ servers: [] })).toEqual({})
  })

  it('moves only keys of the server that goes, and gives them back', () => {
    const ring = {
      servers: ids('a b c d e'),
      keys: Array.from({ length: 500 }, (_, i) => ({ id: `k${i}` })),
    }
    for (const count of [1, 8]) {
      const before = ownersOf(ring, count)
      const less = ownersOf(
        { ...ring, servers: ring.servers.filter(({ id }) => id !== 'c') },
        count,
      )
      const lost = [...before].filter(([, { server }]) => server === 'c').map(([key]) => key)
      const moved = movedKeys(before, less)
      expect(lost.length).toBeGreaterThan(0)
      expect([...moved.keys()]).toEqual(lost)
      expect(new Set(moved.values())).toEqual(new Set(['c']))
      expect(movedKeys(before, ownersOf(ring, count)).size).toBe(0)
    }
  })

  it('shares more evenly with virtual nodes', () => {
    const keys = Array.from({ length: 1000 }, (_, i) => ({ id: `k${i}` }))
    /** Keys of the server that has most of them, over many rings with four servers. */
    const most = (count: number) => {
      const rings = Array.from({ length: 20 }, (_, ring) =>
        ids(`a${ring} b${ring} c${ring} d${ring}`),
      )
      const each = rings.map((servers) => {
        const all = [...ownersOf({ servers, keys }, count).values()].map(({ server }) => server)
        return Math.max(...servers.map(({ id }) => all.filter((one) => one === id).length))
      })
      return each.reduce((a, b) => a + b, 0) / each.length
    }
    expect(most(1)).toBeGreaterThan(450)
    expect(most(32)).toBeLessThan(330)
  })
})

it('keeps the places of a server when it gets more of them', () => {
  const places = (count: number) => spotsOf({ id: 'a', at: 400 }, count).map(({ at }) => at)
  expect(places(1)).toEqual([40])
  expect(places(6).slice(0, 3)).toEqual(places(3))
  expect(
    spotsOf({ id: 'a', at: [10, 20] }, 3)
      .map(({ at }) => at)
      .slice(0, 2),
  ).toEqual([10, 20])
})

it('reads a wrong number of places as one', () => {
  expect([undefined, 0, -3, Number.NaN, 2.7, 1e9].map(readCount)).toEqual([1, 1, 1, 1, 2, 32])
})

it('keeps the first of two with one name, and says what is wrong', () => {
  const ring = readRing({
    servers: [{ id: 'a' }, { id: 'a', at: 5 }, { id: 'b', at: Number.NaN }],
    keys: [{ id: 'a' }, { id: 'k' }],
  })
  expect(ring.servers.map(({ id }) => id)).toEqual(['a', 'b'])
  expect(ring.keys.map(({ id }) => id)).toEqual(['k'])
  expect(ring.problems).toEqual([
    'there is more than one "a", so give each an id of its own',
    '`at` of "b" is not a number',
  ])
  expect(clockwise(350, 10)).toBe(20)
})
