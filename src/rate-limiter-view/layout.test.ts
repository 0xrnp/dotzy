import { expect, it } from 'vitest'
import { LEVELS, placeDots, rangeOf, ticksOf, windowsOf } from './layout'

it('shows whole windows', () => {
  expect(rangeOf([0.75, 1.8], 1)).toEqual({ from: 0, to: 2 })
  expect(rangeOf([0.3, 0.6], 0.1)).toEqual({ from: 0.3, to: 0.6 })
  expect(rangeOf([], 2)).toEqual({ from: 0, to: 2 })
  expect(rangeOf([5, 5], 1)).toEqual({ from: 5, to: 6 })
  expect(windowsOf({ from: 0.5, to: 2 }, 1)).toEqual([
    { from: 0, to: 1 },
    { from: 1, to: 2 },
  ])
  expect(windowsOf({ from: 0, to: 1000 }, 0.01)).toEqual([])
})

it('writes a few round times', () => {
  expect(ticksOf({ from: 0, to: 2 })).toEqual([0, 0.5, 1, 1.5, 2])
  expect(ticksOf({ from: 1.3, to: 9.3 })).toEqual([2, 4, 6, 8])
  expect(ticksOf({ from: 0, to: 0.3 })).toEqual([0, 0.1, 0.2, 0.3])
})

it('puts what comes at the same time on top of each other, and counts the rest', () => {
  const moment = (at: number, request: number) => ({ at, request, passed: true })
  const range = { from: 0, to: 10 }
  expect(placeDots([1, 1, 2].map(moment), range).dots.map(({ level }) => level)).toEqual([0, 1, 0])
  const many = placeDots(
    Array.from({ length: 5000 }, () => moment(1, 0)),
    range,
  )
  expect(many.dots).toHaveLength(LEVELS)
  expect(many.undrawn).toBe(5000 - LEVELS)
  expect(placeDots([moment(11, 0)], range)).toEqual({ dots: [], undrawn: 0 })
})
