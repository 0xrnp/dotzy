import { expect, it } from 'vitest'
import type { FlameFrame } from '.'
import { called, findFrames, follow, isFound, layFrames, readFrames, sumNames } from './frames'

const tree: FlameFrame[] = [
  {
    name: 'main',
    value: 100,
    children: [
      { name: 'read', value: 20 },
      {
        name: 'draw',
        children: [
          { name: 'text', value: 30 },
          { name: 'draw', value: 30 },
        ],
      },
    ],
  },
]
const read = (input: unknown) => readFrames(input).frames
const short = (input: unknown) => read(input).map(({ name, whole, own }) => [name, whole, own])

it('knows the time of a frame with and without what it called, the largest first', () => {
  expect(short(tree)).toEqual([
    ['main', 100, 20],
    ['draw', 60, 0],
    ['text', 30, 30],
    ['draw', 30, 30],
    ['read', 20, 20],
  ])
})

it('adds up what has the same name in the same place', () => {
  const twice = [...tree, { name: 'main', value: 10, children: [{ name: 'read', value: 9 }] }]
  expect(short(twice)).toEqual([
    ['main', 110, 21],
    ['draw', 60, 0],
    ['text', 30, 30],
    ['draw', 30, 30],
    ['read', 29, 29],
  ])
})

it('takes the sum of the parts when a value says less, or is no number', () => {
  const children = [{ name: 'b', value: 5 }]
  expect(short([{ name: 'a', value: 1, children }])[0]).toEqual(['a', 5, 0])
  expect(short([{ name: 'a', value: Number.NaN, children }])[0]).toEqual(['a', 5, 0])
  expect(short([{ name: 'a', value: -3 }, null, 7, { value: 2 }])).toEqual([['(no name)', 2, 2]])
  expect(short(undefined)).toEqual([])
})

it('leaves out a frame that is inside itself, and says so', () => {
  const loop = { name: 'loop', value: 4, children: [] as object[] }
  loop.children.push({ name: 'step', value: 3, children: [loop] })
  const { frames, problems } = readFrames([loop])
  expect(frames.map(({ name }) => name)).toEqual(['loop', 'step'])
  expect(problems).toEqual(['"loop" is inside itself, and is left out there'])
})

it('reads a stack that is deeper than the one of the browser', () => {
  let deep: FlameFrame = { name: 'end', value: 1 }
  for (let i = 0; i < 50_000; i++) deep = { name: 'again', children: [deep] }
  const frames = read([deep])
  expect(frames).toHaveLength(50_001)
  expect(layFrames(frames, -1, 100).at(-1)?.level).toBe(50_000)
})

it('follows a path as far as it leads', () => {
  const frames = read(tree)
  expect(follow(frames, ['main', 'draw', 'text'])).toEqual([0, 1, 2])
  expect(follow(frames, ['main', 'gone', 'text'])).toEqual([0])
  expect(called(frames, 0)).toEqual([1, 4])
})

it('gives every frame its share of the width, under the one that called it', () => {
  const tiles = layFrames(read(tree), -1, 100)
  expect(tiles.map(({ level, left, right, parent }) => [level, left, right, parent])).toEqual([
    [0, 0, 100, -1],
    [1, 0, 60, 0],
    [2, 0, 30, 1],
    [2, 30, 60, 1],
    [1, 60, 80, 0],
  ])
  expect(layFrames(read(tree), 1, 100).map(({ left, right }) => [left, right])).toEqual([
    [0, 100],
    [0, 50],
    [50, 100],
  ])
})

it('joins what is too narrow, and never leaves the frame around it', () => {
  const small = Array.from({ length: 5000 }, (_, i) => ({ name: `s${i}`, value: 0.001 }))
  const frames = read([
    { name: 'a', children: [{ name: 'big', value: 995 }, ...small] },
    { name: 'b', value: 50 },
  ])
  const tiles = layFrames(frames, -1, 100)
  expect(tiles).toHaveLength(4)
  const joined = tiles.find((tile) => tile.joined)
  expect(joined?.joined).toBe(5000)
  expect(joined?.whole).toBeCloseTo(5)
  expect(joined?.right).toBe(tiles[0]?.right)
})

it('counts found frames that are inside each other once', () => {
  const frames = read(tree)
  const found = findFrames(frames, ' DRAW ')
  expect(found?.count).toBe(2)
  expect(found?.whole).toBe(60)
  expect(layFrames(frames, -1, 100).map((tile) => isFound(found, tile))).toEqual([
    false,
    true,
    false,
    true,
    false,
  ])
  expect(findFrames(frames, ' ')).toBeNull()
})

it('finds a frame that is joined with others', () => {
  const small = Array.from({ length: 50 }, (_, i) => ({ name: `s${i}`, value: 0.01 }))
  const frames = read([{ name: 'big', value: 100 }, ...small])
  const joined = layFrames(frames, -1, 100).at(-1)
  expect(joined && isFound(findFrames(frames, 's49'), joined)).toBe(true)
  expect(joined && isFound(findFrames(frames, 'big'), joined)).toBe(false)
})

it('adds up a name from all its places, and a call to itself once', () => {
  expect(sumNames(read(tree)).find(({ name }) => name === 'draw')).toMatchObject({
    whole: 60,
    own: 30,
  })
})
