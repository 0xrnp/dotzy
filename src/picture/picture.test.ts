import { describe, expect, it } from 'vitest'
import type { Point } from '../engine/geometry'
import { beside, leave, swing } from './geometry'
import { readMarks } from './marks'

const near = (points: readonly Point[], wanted: readonly Point[]) =>
  points.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(wanted[i]?.[0] ?? Number.NaN)
    expect(y).toBeCloseTo(wanted[i]?.[1] ?? Number.NaN)
  })

describe('swing', () => {
  const right: Point[] = [
    [20, 0],
    [80, 0],
  ]
  const left: Point[] = [
    [-20, 0],
    [-60, 0],
  ]

  it('starts and ends where it should, and passes below in between, both ways round', () => {
    for (const [from, to] of [
      [right, left],
      [left, right],
    ] as const) {
      near(swing(from, to, 0), from)
      near(swing(from, to, 1), to)
      near(swing(from, to, 0.5), [
        [0, 20],
        [0, 70],
      ])
    }
  })

  it('takes the short way for less than a half turn', () => {
    const up: Point[] = [
      [0, -20],
      [0, -80],
    ]
    const [first] = swing(right, up, 0.5)
    expect(first?.[1]).toBeLessThan(0)
  })
})

describe('leave and beside', () => {
  it('starts a line at the edge of a box, and moves it to its left', () => {
    expect(leave([0, 0], { width: 40, height: 20 }, [100, 0], 5)).toEqual([25, 0])
    near([leave([0, 0], { width: 40, height: 20 }, [0, -100], 5)], [[0, -15]])
    expect(leave([3, 3], { width: 40, height: 20 }, [3, 3], 5)).toEqual([3, 3])
    near(beside([0, 0], [10, 0], 4), [
      [0, -4],
      [10, -4],
    ])
    near(beside([10, 0], [0, 0], 4), [
      [10, 4],
      [0, 4],
    ])
  })
})

describe('readMarks', () => {
  it('lets the strongest mark win', () => {
    const marks = readMarks({ done: [1, 2, 3], active: [2, 3], wrong: [3], muted: [1, 4] })
    expect(['1', '2', '3', '4', '5'].map((key) => marks.get(key))).toEqual([
      'done',
      'active',
      'wrong',
      'muted',
      undefined,
    ])
  })
})
