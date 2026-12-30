import { describe, expect, it } from 'vitest'
import { onAfter, placesOf, readSize } from './filter'
import { arrangeFilter, hashKey, outKey, ROW } from './layout'

const size = { bits: 16, hashes: 3 }

describe('placesOf', () => {
  it('never changes, because published lessons depend on it', () => {
    expect(['bee', 'fox', 'yak', 'elk', 'deer'].map((word) => placesOf(word, size))).toEqual([
      [0, 3, 4],
      [7, 9, 10],
      [15, 1, 2],
      [3, 4, 2],
      [8, 4, 11],
    ])
  })

  it('never says no to a word that is in, and is wrong about as often as the sums say', () => {
    const wide = { bits: 128, hashes: 3 }
    const added = Array.from({ length: 30 }, (_, i) => `in ${i}`)
    const on = onAfter(added, wide)
    const perhaps = (word: string) => placesOf(word, wide).every((place) => on.has(place))
    expect(added.every(perhaps)).toBe(true)
    const wrong = Array.from({ length: 4000 }, (_, i) => `out ${i}`).filter(perhaps).length
    expect(Math.abs(wrong / 4000 - (on.size / 128) ** 3)).toBeLessThan(0.03)
  })

  it('gives each hash function places of its own, spread over the row', () => {
    const seen = Array.from({ length: 3000 }, (_, i) => placesOf(`w${i}`, size))
    for (const nth of [0, 1, 2]) {
      const counts = Array.from(
        { length: 16 },
        (_, place) => seen.filter((places) => places[nth] === place).length,
      )
      for (const count of counts) expect(Math.abs(count - 3000 / 16)).toBeLessThan(65)
    }
    const same = seen.filter(([first, second]) => first === second).length
    expect(Math.abs(same - 3000 / 16)).toBeLessThan(65)
  })
})

it('keeps a filter to a size that can be drawn', () => {
  expect(readSize(size)).toEqual({ size, problems: [] })
  expect(readSize({ bits: 5000, hashes: 0 }).size).toEqual({ bits: 128, hashes: 1 })
  expect(readSize({ bits: Number.NaN, hashes: 2.4 })).toEqual({
    size: { bits: 16, hashes: 2 },
    problems: [
      '`bits` is NaN, but needs a whole number from 2 to 128',
      '`hashes` is 2.4, but needs a whole number from 1 to 8',
    ],
  })
})

describe('arrangeFilter', () => {
  const sizes = {
    node: (id: string) => (id === ROW ? { width: 320, height: 52 } : { width: 60, height: 28 }),
    label: () => ({ width: 0, height: 0 }),
  }

  it('ends each wire above the middle of its place', () => {
    const { nodes, paths, width } = arrangeFilter([0, 15, 7], size, sizes, 600)
    expect(width).toBe(600)
    expect([0, 1, 2].map((nth) => paths.get(outKey(nth))?.at(-1)?.[0])).toEqual([10, 310, 150])
    expect(nodes.get(hashKey(0))?.[0]).toBeGreaterThanOrEqual(30)
  })

  it('stays as high without a word, and gets wider when many functions need it', () => {
    const none = arrangeFilter([], size, sizes, 300)
    expect(none.paths.size).toBe(0)
    expect(none.height).toBe(arrangeFilter([1, 2, 3], size, sizes, 300).height)
    const many = arrangeFilter([], { bits: 2, hashes: 8 }, sizes, 300)
    const xs = Array.from({ length: 8 }, (_, i) => many.nodes.get(hashKey(i))?.[0] ?? 0)
    xs.slice(1).forEach((x, i) => {
      expect(x - (xs[i] ?? 0)).toBeGreaterThanOrEqual(68)
    })
    expect(Math.max(...xs) + 30).toBeLessThanOrEqual(many.width)
  })
})
