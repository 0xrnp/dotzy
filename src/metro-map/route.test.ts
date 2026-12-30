import { expect, it } from 'vitest'
import { type MetroLine, metroRoute } from '.'

const lines: MetroLine[] = [
  { id: 'blue', label: 'Blue', stations: ['a', 'b', 'c', 'd'] },
  { id: 'green', label: 'Green', stations: ['x', 'c', 'y', 'z'] },
  { id: 'red', label: 'Red', stations: ['b', 'c', 'y'] },
]
const said = (route: string[], all = lines) =>
  metroRoute(route, all).map(({ line, stations }) => `${line}: ${stations.join(' ')}`)

it('stays on a line for as long as it goes there', () => {
  expect(said(['a', 'b', 'c', 'd'])).toEqual(['blue: a b c d'])
  expect(said(['d', 'a'])).toEqual(['blue: d c b a'])
})

it('finds the changes, and as few of them as there can be', () => {
  expect(said(['a', 'c', 'z'])).toEqual(['blue: a b c', 'green: c y z'])
  expect(said(['a', 'z'])).toEqual(['blue: a b c', 'green: c y z'])
  // Red goes from b to y without a change, though blue begins at b as well.
  expect(said(['b', 'y'])).toEqual(['red: b c y'])
})

it('goes around what is closed when it can, and through it when it must', () => {
  const closed = lines.map(
    (line): MetroLine =>
      line.id === 'red' ? { ...line, stretches: [{ from: 'c', to: 'y', signal: 'failed' }] } : line,
  )
  expect(said(['b', 'y'], closed)).toEqual(['blue: b c', 'green: c y'])
  const all = lines.map((line): MetroLine => ({ ...line, signal: 'down' }))
  expect(said(['a', 'd'], all)).toEqual(['blue: a b c d'])
})

it('goes the short way around a ring', () => {
  const ring = [{ id: 'ring', label: 'Ring', stations: ['a', 'b', 'c', 'd', 'e', 'a'] }]
  expect(said(['b', 'e'], ring)).toEqual(['ring: b a e'])
  expect(said(['e', 'a', 'b', 'c'], ring)).toEqual(['ring: e a b c'])
})

it('says where no line goes, and goes on after that', () => {
  const far = [...lines, { id: 'far', label: 'Far', stations: ['p', 'q'] }]
  expect(said(['a', 'b', 'p', 'q'], far)).toEqual(['blue: a b', 'null: b p', 'far: p q'])
  expect(said(['a', 'nowhere'])).toEqual(['null: a nowhere'])
})

it('has nothing to say about one station, or none', () => {
  expect(said([])).toEqual([])
  expect(said(['a'])).toEqual([])
  expect(said(['a', 'a'])).toEqual([])
})

it('goes back the way it came when the route does', () => {
  expect(said(['a', 'b', 'a'])).toEqual(['blue: a b a'])
})

it('is quick on a large network', () => {
  const id = (x: number, y: number) => `${x} ${y}`
  const far = Array.from({ length: 40 }, (_, i) => i)
  const grid = far.flatMap((i): MetroLine[] => [
    { id: `row ${i}`, label: '', stations: far.map((x) => id(x, i)) },
    { id: `column ${i}`, label: '', stations: far.map((y) => id(i, y)) },
  ])
  const legs = metroRoute([id(0, 0), id(39, 39)], grid)
  expect(legs).toHaveLength(2)
  expect(legs.flatMap(({ stations }) => stations)).toHaveLength(80)
})
