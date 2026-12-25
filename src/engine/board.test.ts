import { describe, expect, it } from 'vitest'
import { sharpness } from './board'
import { largest, smallest } from './geometry'

describe('sharpness', () => {
  it('follows the screen, up to two', () => {
    expect([1, 1.5, 3, 0].map((ratio) => sharpness(800, 600, ratio))).toEqual([1, 1.5, 2, 1])
  })

  it('never makes a drawing that a browser leaves empty', () => {
    for (const [width, height] of [
      [1200, 34_668],
      [60_000, 20],
      [5000, 5000],
    ] as const) {
      const scale = sharpness(width, height, 2)
      expect(Math.max(width, height) * scale).toBeLessThanOrEqual(16_384)
      expect(width * height * scale ** 2).toBeLessThanOrEqual(16_777_217)
    }
  })
})

it('finds the largest and the smallest of more values than the call stack holds', () => {
  const values = Array.from({ length: 1_000_000 }, (_, i) => i)
  expect(() => Math.max(...values)).toThrow(RangeError)
  expect([largest(values), smallest(values)]).toEqual([999_999, 0])
  expect(largest([], 1)).toBe(1)
})
