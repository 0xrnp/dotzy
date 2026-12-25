import { describe, expect, it } from 'vitest'
import { type Row, swell } from './lens'

const row: Row = { count: 6, size: 48, gap: 8, before: 200, after: 200 }
const pitch = row.size + row.gap
/** Left and right end of one, measured from the left end of the row at rest. */
const ends = (row: Row, { items }: ReturnType<typeof swell>) =>
  items.map(({ scale, shift }, i) => {
    const middle = i * (row.size + row.gap) + row.size / 2 + shift
    return [middle - (scale * row.size) / 2, middle + (scale * row.size) / 2] as const
  })

describe('swell', () => {
  it('leaves the row alone when it is not there', () => {
    const { items, left, right } = swell(row, 100, 1.6, 0)
    for (const { scale, shift } of items) {
      expect(scale).toBeCloseTo(1)
      expect(shift).toBeCloseTo(0)
    }
    expect([left, right].map(Math.round)).toEqual([0, 0])
  })

  it('makes the one under the pointer the largest, and never lets two overlap', () => {
    for (let x = 0; x <= 6 * pitch; x += 7) {
      const swollen = swell(row, x, 1.8, 1)
      const all = ends(row, swollen)
      for (const [i, [start]] of all.entries()) {
        const before = all[i - 1]
        if (before) expect(start - before[1]).toBeCloseTo(row.gap)
      }
    }
    const { items } = swell(row, 2 * pitch + 24, 1.8, 1)
    expect(items[2]?.scale).toBeCloseTo(1.8)
    expect(items.every(({ scale }) => scale <= 1.8 + 1e-9)).toBe(true)
  })

  it('keeps under the pointer what is there', () => {
    const [start, end] = ends(row, swell(row, 3 * pitch, 1.6, 1))[3] ?? [0, 0]
    expect(start).toBeCloseTo(3 * pitch)
    expect(end).toBeGreaterThan(3 * pitch)
  })

  it('stays inside its room when there is none to spare', () => {
    const tight = { ...row, before: 4, after: 4 }
    for (let x = 0; x <= 6 * pitch; x += 7) {
      const { left, right } = swell(tight, x, 2, 1)
      expect(left).toBeGreaterThanOrEqual(-4 - 1e-6)
      expect(right).toBeLessThanOrEqual(4 + 1e-6)
    }
  })
})
