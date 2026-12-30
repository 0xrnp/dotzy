import { expect, it } from 'vitest'
import type { MetroLine, MetroStation } from '.'
import { cutEnds, drawHop, planMap, walk } from './layout'
import { around } from './names'
import { placeMap } from './place'
import { readMap } from './read'

const place = (id: string, x: number, y: number): MetroStation => ({ id, label: id, x, y })
const line = (id: string, stations: string): MetroLine => ({
  id,
  label: id,
  stations: [...stations],
})
const plan = (stations: MetroStation[], lines: MetroLine[]) => {
  const read = readMap(stations, lines)
  const { hops, marks } = planMap(read.stations, read.tracks)
  const draw = (id: string, hop: number) => drawHop(hops.get(id)?.[hop] ?? [], 100)
  return { draw, marks }
}

it('goes level, upright or at 45 degrees, with one bend', () => {
  expect(walk([0, 0], [3, 1], true)).toEqual([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 1],
  ])
  expect(walk([0, 0], [3, 1], false)).toEqual([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 1],
  ])
  expect(walk([2, 2], [2, 0], true)).toEqual([
    [2, 2],
    [2, 1],
    [2, 0],
  ])
})

it('bends where the line goes on the straightest', () => {
  // It comes level into b, so it leaves b level, and turns only once before c.
  const { draw } = plan([place('a', 0, 0), place('b', 2, 0), place('c', 5, 1)], [line('l', 'abc')])
  expect(draw('l', 1).some(([x, y]) => x > 380 && x < 400 && Math.abs(y) < 0.01)).toBe(true)
})

it('bends the other way to pass no station that it does not stop at', () => {
  const stations = [place('a', 0, 0), place('b', 3, 1), place('other', 1, 1)]
  const { draw } = plan(stations, [line('l', 'ab')])
  expect(draw('l', 0).every(([, y]) => y <= 100)).toBe(true)
  expect(draw('l', 0).some(([x, y]) => Math.hypot(x - 100, y - 100) < 20)).toBe(false)
})

it('puts lines beside each other, whichever way they run', () => {
  const stations = [place('a', 0, 0), place('b', 1, 0)]
  const { draw, marks } = plan(stations, [line('one', 'ab'), line('two', 'ba')])
  const [one, two] = [draw('one', 0), draw('two', 0)]
  expect(Math.abs((one[0]?.[1] ?? 0) - (two[0]?.[1] ?? 0))).toBeCloseTo(12)
  expect(marks.get('a')).toMatchObject({ width: 0, height: 12, lines: ['one', 'two'] })
})

it('gives the outer side to the line that turns off there, at both ends', () => {
  // Up comes from above and leaves upwards, down the same below, in either order and direction.
  const stations = [
    place('u', 0, 0),
    place('d', 0, 2),
    place('a', 1, 1),
    place('b', 2, 1),
    place('v', 3, 0),
    place('e', 3, 2),
  ]
  for (const lines of [
    [line('up', 'uabv'), line('down', 'dabe')],
    [line('down', 'dabe'), line('up', 'uabv')],
    [line('up', 'vbau'), line('down', 'dabe')],
    [line('down', 'ebad'), line('up', 'uabv')],
  ]) {
    const { draw } = plan(stations, lines)
    const height = (id: string) => draw(id, 1)[0]?.[1] ?? 0
    expect(height('up')).toBeLessThan(height('down'))
  }
})

it('draws no line over another one that stops more often', () => {
  const stations = [place('a', 0, 0), place('b', 1, 0), place('c', 2, 0)]
  const { draw } = plan(stations, [line('slow', 'abc'), line('fast', 'ac')])
  expect(draw('slow', 0)[0]?.[1]).not.toBeCloseTo(draw('fast', 0)[0]?.[1] ?? 0)
})

it('ends a line at the mark of its station', () => {
  const box = around([0, 0], 20, 20)
  const far = around([100, 0], 20, 20)
  const points = cutEnds(
    [
      [0, 0],
      [100, 0],
    ],
    box,
    far,
  )
  expect(points[0]?.[0]).toBeCloseTo(10, 0)
  expect(points.at(-1)?.[0]).toBeCloseTo(90, 0)
})

it('leaves out what cannot be drawn, and says why', () => {
  const { stations, tracks, problems } = readMap(
    [
      place('a', 0, 0),
      place('a', 1, 0),
      place('b', 0, 0),
      place('c', Number.NaN, 0),
      place('d', 9000, 0),
      place('e', 2, 2),
    ],
    [
      { ...line('l', 'aaxe'), stretches: [{ from: 'a', to: 'x', signal: 'failed' }] },
      line('l', 'ae'),
    ],
  )
  expect(stations.map(({ id }) => id)).toEqual(['a', 'e'])
  expect(tracks.map(({ stops }) => stops)).toEqual([['a', 'e']])
  expect(problems).toEqual([
    'there is more than one station "a"',
    'stations "a" and "b" have the same place',
    'station "c" has no place',
    'station "d" is too far away from the others',
    'line "l" stops at "x", which is not there',
    'line "l" has no stretch from "a" to "x"',
    'there is more than one line "l"',
  ])
})

it('lays out a large network without a long wait', () => {
  const stations = Array.from({ length: 1600 }, (_, i) =>
    place(`${i}`, (i % 40) * 3, Math.floor(i / 40) * 2 + (i % 2)),
  )
  const lines = Array.from({ length: 40 }, (_, row): MetroLine => {
    const stops = Array.from({ length: 40 }, (_, i) => `${row * 40 + i}`)
    return { id: `${row}`, label: '', stations: stops }
  })
  const start = performance.now()
  const read = readMap(stations, lines)
  const made = planMap(read.stations, read.tracks)
  const names = { node: () => ({ width: 60, height: 16 }), label: () => ({ width: 0, height: 0 }) }
  const drawn = placeMap(read.stations, read.tracks, made)(names, 1000)
  expect(drawn.paths.size).toBe(1560)
  expect(performance.now() - start).toBeLessThan(2000)
})
