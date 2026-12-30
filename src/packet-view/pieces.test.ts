import { describe, expect, it } from 'vitest'
import { neighbour, placeFields, WIDTHS } from './pieces'

const field = (name: string, bits: number) => ({ name, bits })
const cut = (...bits: number[]) =>
  placeFields(bits.map((one, i) => field(`f${i}`, one))).placed.map(({ pieces }) => pieces)

describe('placeFields', () => {
  it('cuts at the end of each byte, so no piece crosses a row of any width', () => {
    const pieces = cut(4, 3, 13, 48, 1, 27).flat()
    let at = 0
    for (const { start, bits } of pieces) {
      expect(start).toBe(at)
      at += bits
      expect(Math.floor(start / 8)).toBe(Math.floor((at - 1) / 8))
    }
    expect(at).toBe(96)
  })

  it('knows how wide the first part of a field is in each row', () => {
    const [, second] = cut(16, 48)
    // 16 bits are left of the first row of 32, and pieces are 8 bits wide.
    expect(second?.[0]?.share).toEqual({ 32: 2, 16: 2, 8: 1 })
    expect(cut(32)[0]?.[0]?.share).toEqual({ 32: 4, 16: 2, 8: 1 })
    expect(cut(3)[0]?.[0]?.share).toEqual({ 32: 1, 16: 1, 8: 1 })
  })

  it('draws an edge to another field, and none inside a field', () => {
    const [first, second] = cut(16, 48)
    expect(first?.[0]).toMatchObject({ left: { 32: 0, 16: 0, 8: 0 }, top: { 32: 1, 16: 1, 8: 1 } })
    expect(second?.map(({ left }) => left[32])).toEqual([1, 0, 0, 0, 0, 0])
    expect(second?.map(({ left }) => left[16])).toEqual([0, 0, 0, 0, 0, 0])
    expect(second?.map(({ top }) => top[32]).join('')).toBe('111100')
    expect(second?.map(({ top }) => top[16]).join('')).toBe('110000')
  })

  it('draws the start of a very long field, and what follows at the right place', () => {
    const { placed } = placeFields([field('data', 8 * 65535), field('end', 8)])
    const [data, end] = placed
    expect(data?.pieces.length).toBeLessThanOrEqual(32)
    expect(end?.start).toBe(8 * 65535)
    for (const width of WIDTHS) expect((end?.drawn ?? 0) % width).toBe((8 * 65535) % width)
  })

  it('leaves out a field without a length, and names it', () => {
    const { placed, problems } = placeFields([
      field('a', 8),
      field('b', 0),
      field('c', Number.NaN),
      field('d', 1.5),
      field('a', 8),
    ])
    expect(placed.map(({ start }) => start)).toEqual([0, 8])
    expect(problems).toHaveLength(4)
  })
})

describe('neighbour', () => {
  const { placed } = placeFields([
    field('a', 16),
    field('b', 16),
    field('long', 64),
    field('c', 24),
  ])

  it('goes to the row above or below, past a field of many rows', () => {
    expect(neighbour(placed, 1, 1, 32)).toBe(2)
    expect(neighbour(placed, 2, 1, 32)).toBe(3)
    expect(neighbour(placed, 3, -1, 32)).toBe(2)
    expect(neighbour(placed, 2, -1, 32)).toBe(0)
    expect(neighbour(placed, 0, 1, 16)).toBe(1)
  })

  it('stays at the edge', () => {
    expect(neighbour(placed, 0, -1, 32)).toBe(0)
    expect(neighbour(placed, 3, 1, 32)).toBe(3)
    expect(neighbour([], 0, 1, 32)).toBe(0)
  })
})
