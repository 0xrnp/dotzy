import { describe, expect, it } from 'vitest'
import { type Box, beam, type End, edgeAt, facing, outOf, spread, turnTo } from './path'

const box = (left: number, top: number, width = 100, height = 40): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
})
const middle = box(400, 400)

describe('the side of a wire', () => {
  it('is the one that looks at the other element', () => {
    expect(facing(middle, box(700, 420))).toBe('right')
    expect(facing(middle, box(100, 420))).toBe('left')
    expect(facing(middle, box(420, 100))).toBe('top')
    expect(facing(middle, box(420, 700))).toBe('bottom')
  })

  it('does not jump there and back when two sides are as good', () => {
    // 100 to the right of it and 105 below.
    const corner = box(600, 545)
    expect(facing(middle, corner)).toBe('bottom')
    expect(facing(middle, corner, 'right')).toBe('right')
    expect(facing(middle, box(600, 700), 'right')).toBe('bottom')
  })

  it('stays the same for an element that scrolled out of sight', () => {
    expect(facing({ ...middle, cut: true }, box(420, 700), 'right')).toBe('right')
  })
})

describe('wires at one side', () => {
  const end = (other: Box, side: End['side'] = 'right', element: unknown = 'a'): End => ({
    element,
    box: middle,
    other,
    side,
  })

  it('stand next to each other in the order of where they lead', () => {
    const [low = 0, high = 0, straight = 0] = spread([
      end(box(700, 700)),
      end(box(700, 100)),
      end(box(700, 400)),
    ])
    expect(high).toBeLessThan(straight)
    expect(straight).toBeLessThan(low)
    expect(straight).toBeCloseTo(1.5)
  })

  it('keep on their side, however many there are', () => {
    const many = spread(Array.from({ length: 200 }, (_, i) => end(box(700, i * 10))))
    expect(new Set(many).size).toBe(200)
    for (const place of many) expect(Math.floor(place)).toBe(1)
  })

  it('run beside each other between the same two elements, and do not cross', () => {
    const other = box(700, 400)
    const there: End = { element: 'b', box: other, other: middle, side: 'left' }
    const [a = 0, b = 0, c = 0, d = 0] = spread([end(other), there, end(other), there])
    const y = (of: Box, place: number, side: End['side']) => edgeAt(of, place, outOf(side))[1]
    expect(y(middle, a, 'right')).toBeLessThan(y(middle, c, 'right'))
    expect(y(other, b, 'left')).toBeLessThan(y(other, d, 'left'))
  })
})

describe('the way', () => {
  it('starts and ends beside the elements', () => {
    expect(edgeAt(middle, 1.5, outOf('right'))).toEqual([503, 420])
    expect(edgeAt(middle, 3.5, outOf('left'))).toEqual([397, 420])
    expect(edgeAt(middle, 0.5, outOf('top'))[1]).toBe(397)
    expect(edgeAt(middle, 2.5, outOf('bottom'))[1]).toBe(443)
  })

  it('is straight with no curve, and leaves straight on with one', () => {
    expect(beam([0, 0], 0, [100, 100], Math.PI, 0)).toHaveLength(2)
    const [, second = [0, 0]] = beam([0, 0], 0, [100, 100], Math.PI, 1)
    expect(second[0]).toBeGreaterThan(second[1] * 4)
  })

  it('goes out before it turns back', () => {
    const back = beam([0, 0], 0, [-200, 60], 0, 1)
    expect(Math.max(...back.map(([x]) => x))).toBeGreaterThan(10)
  })

  it('turns the short way round', () => {
    expect(turnTo(3.9, 0.1, 4, 0.5)).toBeCloseTo(4)
    expect(turnTo(0.1, 3.9, 4, 0.5)).toBeCloseTo(0)
    expect(turnTo(1, 1.0001, 4, 0.5)).toBe(1.0001)
  })
})
