import { afterEach, expect, it, vi } from 'vitest'
import { fakeCanvases, stop } from '../dot-board/canvas.test.helper'
import { GameStage } from './stage'

afterEach(stop)

it('draws lit dots over a quiet grid, and nothing beside the board', () => {
  vi.useFakeTimers()
  const dots = fakeCanvases()
  const canvas = document.createElement('canvas')
  const options = { columns: 3, rows: 2, gap: 8, motion: 'off' } as const
  const stage = new GameStage(canvas, options, () => false)
  const inks = () => dots(canvas, 3).map((dot) => dot.ink)

  const frame = () => {
    stage.show(0)
    vi.advanceTimersByTime(50)
  }
  frame()
  // No two dots are quite as large as each other.
  const grid = inks()
  const quiet = grid[0] ?? 0
  expect(quiet).toBeGreaterThan(0)
  stage.dot(1, 0)
  stage.dot(2, 1, { size: Number.NaN, strength: Number.NaN })
  for (const [column, row] of [
    [3, 0],
    [-1, 0],
    [0, 2],
    [Number.NaN, 0],
    [0, Number.POSITIVE_INFINITY],
  ] as const) {
    stage.dot(column, row)
    stage.ripple(column, row)
  }
  frame()
  expect(inks().map((ink) => ink > quiet * 3)).toEqual([false, true, false, false, false, true])
  stage.clear()
  frame()
  expect(inks()).toEqual(grid)
  stage.destroy()
})

it('sends a ring over the dots around a place, and comes to rest', () => {
  vi.useFakeTimers()
  const dots = fakeCanvases()
  const canvas = document.createElement('canvas')
  const options = { columns: 20, rows: 1, gap: 8, motion: 'lively' } as const
  const stage = new GameStage(canvas, options, () => false)
  stage.show(0)
  vi.advanceTimersByTime(100)
  const inks = () => dots(canvas, 20).map((dot) => dot.ink)
  const before = inks()

  stage.ripple(2, 0)
  stage.show(0)
  vi.advanceTimersByTime(180)
  const during = inks()
  expect(during[4]).toBeGreaterThan((before[4] ?? 0) * 1.5)
  expect(during[19]).toBe(before[19])
  vi.advanceTimersByTime(1000)
  expect(inks()).toEqual(before)
  expect(vi.getTimerCount()).toBe(0)
  stage.destroy()
})
