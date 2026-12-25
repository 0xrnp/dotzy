import { describe, expect, it, vi } from 'vitest'
import { Board, sharpness } from './board'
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

describe('Board', () => {
  it('draws again after a zoom, and only when something is different', async () => {
    let tell = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          tell = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const canvas = document.createElement('canvas')
    Object.defineProperties(canvas, { clientWidth: { value: 100 }, clientHeight: { value: 10 } })
    vi.stubGlobal('devicePixelRatio', 1)
    const board = new Board(canvas, { wires: [], motion: 'off' })
    const layout = vi.spyOn(board, 'layout')
    await Promise.resolve()
    expect(canvas.width).toBe(100)
    tell()
    expect(layout).not.toHaveBeenCalled()
    vi.stubGlobal('devicePixelRatio', 2)
    tell()
    await Promise.resolve()
    expect(canvas.width).toBe(200)
    board.destroy()
    vi.unstubAllGlobals()
  })

  it('measures all of a page before it gives any canvas its size', async () => {
    const order: string[] = []
    const make = (name: string) => {
      const canvas = document.createElement('canvas')
      Object.defineProperties(canvas, {
        clientWidth: {
          get: () => {
            order.push(`measure ${name}`)
            return 100
          },
        },
        clientHeight: { value: 10 },
        width: { get: () => 0, set: () => order.push(`size ${name}`) },
      })
      return new Board(canvas, { wires: [], motion: 'off' })
    }
    const boards = [make('a'), make('b')]
    await Promise.resolve()
    expect(order).toEqual(['measure a', 'measure b', 'size a', 'size b'])
    for (const board of boards) board.destroy()
  })
})
