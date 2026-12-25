import { describe, expect, it } from 'vitest'
import {
  betweenViews,
  type CanvasView,
  fitView,
  keepNear,
  makeWay,
  nextIn,
  overlaps,
  under,
  zoomAt,
} from './geometry'

const size = { width: 800, height: 600 }
const limits = { min: 0.1, max: 2 }

describe('the view', () => {
  it('keeps what is under the pointer where it is while it zooms', () => {
    const view: CanvasView = { x: 120, y: -40, zoom: 0.7 }
    const at = { x: 90, y: 510 }
    const held = under(view, size, at)
    for (const zoom of [0.2, 1, 1.9]) {
      const next = under(zoomAt(view, size, at, zoom, limits), size, at)
      expect(next.x).toBeCloseTo(held.x)
      expect(next.y).toBeCloseTo(held.y)
    }
  })

  it('stays between its limits', () => {
    const view: CanvasView = { x: 0, y: 0, zoom: 1 }
    expect(zoomAt(view, size, { x: 0, y: 0 }, 50, limits).zoom).toBe(2)
    expect(zoomAt(view, size, { x: 0, y: 0 }, 0, limits).zoom).toBe(0.1)
  })

  it('fits everything in the window, and does not blow up what is small', () => {
    const box = { x: 100, y: 100, width: 3000, height: 1000 }
    const view = fitView(box, size, limits)
    expect(view).toMatchObject({ x: 1600, y: 600 })
    expect(box.width * view.zoom).toBeLessThanOrEqual(size.width)
    expect(fitView({ x: 0, y: 0, width: 50, height: 20 }, size, limits).zoom).toBe(1)
  })

  it('never leaves the content behind', () => {
    const box = { x: 0, y: 0, width: 200, height: 100 }
    const far = keepNear({ x: 9999, y: -9999, zoom: 1 }, size, box)
    expect(far.x - size.width / 2).toBeLessThan(box.width)
    expect(far.y + size.height / 2).toBeGreaterThan(0)
  })

  it('arrives exactly where it was sent', () => {
    const to = { x: 7, y: 8, zoom: 0.31 }
    expect(betweenViews({ x: 0, y: 0, zoom: 1 }, to, 1)).toEqual(to)
  })
})

it('finds the closest one in a direction', () => {
  const box = (x: number, y: number) => ({ x, y, width: 100, height: 40 })
  const others = [
    ['near', box(200, 10)],
    ['far', box(500, 0)],
    ['below', box(0, 200)],
  ] as const
  expect(nextIn('right', box(0, 0), others)).toBe('near')
  expect(nextIn('down', box(0, 0), others)).toBe('below')
  expect(nextIn('left', box(0, 0), others)).toBeUndefined()
})

describe('makeWay', () => {
  const box = (x: number, y: number) => ({ x, y, width: 100, height: 40 })
  const boxes = new Map([
    ['long', box(0, 0)],
    ['beside', box(200, 0)],
    ['under', box(0, 60)],
    ['last', box(200, 120)],
  ])
  const sizeOf = (heights: Record<string, number>) =>
    new Map([...boxes].map(([id]) => [id, { width: 100, height: heights[id] ?? 40 }]))

  it('moves only what is under a box that has grown, and nothing overlaps', () => {
    const sizes = sizeOf({ long: 300, under: 90 })
    const places = makeWay(boxes, sizes)
    expect(places.get('beside')).toEqual({ x: 200, y: 0 })
    expect(places.get('under')).toEqual({ x: 0, y: 320 })
    const all = [...places].map(([id, at]) => ({ ...at, ...(sizes.get(id) ?? box(0, 0)) }))
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
    })
  })

  it('makes way once for two that grow beside each other', () => {
    expect(makeWay(boxes, sizeOf({ long: 140, beside: 140 })).get('last')?.y).toBe(220)
  })

  it('lets everything back when it is small again', () => {
    for (const [id, { x, y }] of boxes)
      expect(makeWay(boxes, sizeOf({ long: 20 })).get(id)).toEqual({ x, y })
  })
})
