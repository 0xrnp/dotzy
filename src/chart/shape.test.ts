import { describe, expect, it } from 'vitest'
import { makeTrack, type Point } from '../engine/geometry'
import { readChart, xTicks } from './model'
import { dateLabel, dateTicks, decimals, numberTicks, spread, valueAxis } from './scale'
import { clip, type Dots, dash, pointAt, runs, shareAt, smooth, thin, thinTo } from './shape'

describe('number ticks', () => {
  it('tells large numbers apart that lie close together', () => {
    const start = 1_798_166_400_001
    expect(numberTicks(start, start + 29, 4).map((tick) => tick - start)).toEqual([9, 19, 29])
    expect(numberTicks(0, 0.4, 4)).toEqual([0, 0.1, 0.2, 0.3, 0.4])
    expect(numberTicks(0, 3e-15, 3)).toEqual([0, 1e-15, 2e-15, 3e-15])
  })

  it('are round, inside the range and free of rounding dust', () => {
    expect(numberTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(numberTicks(-30, 70, 5)).toEqual([-20, 0, 20, 40, 60])
    expect(numberTicks(1e6, 3e6, 4)).toEqual([1e6, 1.5e6, 2e6, 2.5e6, 3e6])
  })

  it('widen the y axis to whole steps, also below zero', () => {
    expect(valueAxis(-31, 63, 4)).toEqual({ min: -50, max: 100, ticks: [-50, 0, 50, 100] })
  })

  it('make room around a range with no height', () => {
    expect(valueAxis(0, 0, 4)).toMatchObject({ min: 0, max: 1 })
    const { min, max } = valueAxis(5, 5, 4)
    expect(min).toBeLessThan(5)
    expect(max).toBeGreaterThan(5)
    expect(valueAxis(-5, -5, 4).max).toBeGreaterThan(-5)
  })

  it('say how many decimals tell them apart', () => {
    expect([decimals([0, 20]), decimals([0, 0.5]), decimals([0, 0.02])]).toEqual([0, 1, 2])
  })
})

describe('date ticks', () => {
  const between = (from: Date, to: Date, count: number) =>
    dateTicks(from.getTime(), to.getTime(), count).map(({ at }) => at)

  it('fall on local hours', () => {
    expect(between(new Date(2026, 4, 2, 9, 20), new Date(2026, 4, 2, 13, 5), 5)).toEqual(
      [10, 11, 12, 13].map((hour) => new Date(2026, 4, 2, hour)),
    )
  })

  it('start weeks on Monday, across a change of month', () => {
    const ticks = between(new Date(2026, 9, 1), new Date(2026, 10, 26), 9)
    expect(ticks).toHaveLength(8)
    expect(ticks.every((tick) => tick.getDay() === 1 && tick.getHours() === 0)).toBe(true)
  })

  it('use months and years for long ranges, never more than asked for', () => {
    expect(between(new Date(2025, 10, 9), new Date(2026, 3, 9), 6)).toEqual(
      [11, 12, 13, 14, 15].map((month) => new Date(2025, month, 1)),
    )
    const years = between(new Date(1950, 0, 1), new Date(2026, 0, 1), 8)
    expect(years.length).toBeLessThanOrEqual(8)
    expect(years.map((year) => year.getFullYear() % 10)).toEqual(years.map(() => 0))
  })

  it('name the larger unit where it starts', () => {
    expect(dateLabel(new Date(2027, 0, 1), 1)).toBe('2027')
    expect(dateLabel(new Date(2026, 4, 2, 0, 0), 3)).toBe(dateLabel(new Date(2026, 4, 2), 2))
  })
})

describe('labels along x', () => {
  it('are thinned until they fit', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ name: `a long name ${i}`, n: i }))
    const model = readChart(rows, 'name', [{ key: 'n', label: 'n' }], [], 'bar')
    expect(xTicks(model, 'bar', 2000, undefined)).toHaveLength(12)
    expect(xTicks(model, 'bar', 500, undefined).map(({ value }) => value)).toEqual([
      'a long name 0',
      'a long name 4',
      'a long name 8',
    ])
  })
})

describe('labels at the line ends', () => {
  it('keep their order and their distance', () => {
    expect(spread([50, 10, 52], 20, 100)).toEqual([50, 10, 70])
    expect(spread([98, 99, 100], 20, 100)).toEqual([60, 80, 100])
  })
})

describe('gaps', () => {
  const dots: Dots = [[0, 1], [1, 2], null, null, [4, 5], null]

  it('split a line, and are never crossed', () => {
    expect(runs(dots)).toEqual([
      [
        [0, 1],
        [1, 2],
      ],
      [[4, 5]],
    ])
    expect(pointAt([0, 1, 2, 3, 4, 5], dots, 1.5)).toBeNull()
    expect(pointAt([0, 1, 2, 3, 4, 5], dots, 0.5)).toEqual([0.5, 1.5])
  })

  it('survive thinning, even inside one column', () => {
    const kept = thin([0, 0.1, 0.2, 0.3], [[0, 1], null, null, [0.3, 1]], 100)
    expect(kept).toEqual([0, 1, 3])
  })
})

describe('thinning', () => {
  const noise = (i: number) => 100 + 10 * Math.sin(i * 1.3)
  const points = Array.from({ length: 1000 }, (_, i): Point => [i * 0.6, noise(i)])
  points[437] = [437 * 0.6, 3]
  points[802] = [802 * 0.6, 240]
  const places = points.map(([x]) => x)

  it('keeps spikes one point wide, and both ends', () => {
    const kept = thinTo(places, points, 1500)
    expect(kept.length).toBeLessThan(250)
    expect(kept).toEqual(expect.arrayContaining([0, 437, 802, 999]))
    expect(kept).toEqual([...kept].sort((a, b) => a - b))
  })

  it('leaves a short line alone', () => {
    const few = points.filter((_, i) => i % 50 === 0)
    expect(
      thinTo(
        few.map(([x]) => x),
        few,
        10000,
      ),
    ).toHaveLength(few.length)
  })

  it('keeps the same points while a window slides over them', () => {
    const inside = (from: number) =>
      thin(places.slice(from), points.slice(from), 6)
        .map((i) => i + from)
        .filter((i) => i > 40 && i < 960)
    expect(inside(7)).toEqual(inside(0))
  })
})

describe('drawing', () => {
  it('curves without passing its points', () => {
    const curved = smooth([
      [0, 10],
      [30, 10],
      [60, 90],
      [90, 0],
      [120, 0],
    ])
    const heights = curved.map(([, y]) => y)
    expect(Math.max(...heights)).toBeCloseTo(90)
    expect(Math.min(...heights)).toBeCloseTo(0)
    expect(curved.filter(([x]) => x < 30).every(([, y]) => Math.abs(y - 10) < 1e-6)).toBe(true)
  })

  it('cuts a line exactly at the edges of the plot', () => {
    const line: Point[] = [
      [-10, 0],
      [10, 20],
      [30, 40],
    ]
    expect(clip(line, 0, 20)).toEqual([
      [0, 10],
      [10, 20],
      [20, 30],
    ])
    expect(clip(line, 40, 50)).toEqual([])
  })

  it('dashes a track and finds how much lies before a place', () => {
    const track = makeTrack([
      [0, 0],
      [600, 0],
    ])
    const dashes = dash(track, [24, 12])
    expect(dashes).toHaveLength(17)
    expect(dashes[1]?.points[0]).toEqual([36, 0])
    expect(shareAt(track, 150)).toBeCloseTo(0.25)
    expect(shareAt(track, 900)).toBe(1)
    expect(shareAt(track, -5)).toBe(0)
  })
})
