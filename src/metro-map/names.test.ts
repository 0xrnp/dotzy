import { expect, it } from 'vitest'
import { around, lengthInside, type NamedMark, placeNames } from './names'

const mark = (id: string, x: number, y: number, width = 60): NamedMark => ({
  id,
  boxes: [around([x, y], 12, 12)],
  name: { width, height: 16 },
})

it('puts a name to the right of its station when nothing is there', () => {
  const { places, clashes } = placeNames([mark('a', 0, 0)], [])
  expect(places.get('a')).toEqual([41, 0])
  expect(clashes).toBe(0)
})

it('keeps names off the lines', () => {
  const level = placeNames(
    [mark('a', 0, 0)],
    [
      [
        [-200, 0],
        [200, 0],
      ],
    ],
  )
  expect(level.places.get('a')).toEqual([0, 19])
  const upright = placeNames(
    [mark('a', 0, 0)],
    [
      [
        [0, -200],
        [0, 200],
      ],
    ],
  )
  expect(upright.places.get('a')).toEqual([41, 0])
  const star = [
    [
      [-200, 0],
      [200, 0],
    ],
    [
      [0, -200],
      [0, 200],
    ],
    [
      [-200, -200],
      [200, 200],
    ],
  ] as const
  const [x, y] = placeNames([mark('a', 0, 0)], star).places.get('a') ?? [0, 0]
  expect(Math.sign(x) * Math.sign(y)).toBe(-1)
})

it('keeps names off each other and off other stations', () => {
  const row = [mark('a', 0, 0, 90), mark('b', 50, 0, 90), mark('c', 100, 0, 90)]
  const line = [
    [
      [-200, 0],
      [300, 0],
    ],
  ] as const
  const { places, clashes } = placeNames(row, line)
  expect(clashes).toBe(0)
  const boxes = [...places.values()].map((at) => around(at, 90, 16))
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1))
      expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(
        false,
      )
})

it('says how many names have no free side', () => {
  const lines = [-40, -24, -8, 0, 8, 24, 40].map(
    (y) =>
      [
        [-300, y],
        [300, y],
      ] as [[number, number], [number, number]],
  )
  expect(placeNames([mark('a', 0, 0)], lines).clashes).toBe(1)
})

it('takes the other end of a line when the first has no room', () => {
  const lines = [-40, -24, -8, 0, 8, 24, 40].map(
    (y) =>
      [
        [-300, y],
        [300, y],
      ] as [[number, number], [number, number]],
  )
  const tag = { ...mark('tag', 0, 0), boxes: [around([0, 0], 12, 12), around([900, 0], 12, 12)] }
  const { places, clashes } = placeNames([tag], lines)
  expect(clashes).toBe(0)
  expect(places.get('tag')).toEqual([941, 0])
})

it('measures how much of a line is in a box', () => {
  const box = { left: 0, top: 0, right: 10, bottom: 10 }
  expect(lengthInside([-5, 5], [15, 5], box)).toBeCloseTo(10)
  expect(lengthInside([0, 0], [20, 20], box)).toBeCloseTo(Math.hypot(10, 10))
  expect(lengthInside([-5, 11], [15, 11], box)).toBe(0)
  expect(lengthInside([12, 5], [20, 5], box)).toBe(0)
})
