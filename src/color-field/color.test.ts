import { describe, expect, it } from 'vitest'
import { contrast, fromHsv, parse, type Rgb, toHsv, write } from './color'

const some: Rgb[] = [
  [0, 0, 0],
  [255, 255, 255],
  [128, 128, 128],
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [58, 123, 213],
  [250, 240, 3],
  [17, 4, 90],
  [201, 199, 200],
]

describe('colours', () => {
  it.each(some)('come back the same from every form: %i %i %i', (...rgb) => {
    expect(fromHsv(toHsv(rgb))).toEqual(rgb)
    expect(parse(write(rgb, 'hex'))).toEqual(rgb)
    expect(parse(write(rgb, 'oklch'))).toEqual(rgb)
  })

  it('are written as CSS does', () => {
    expect(write([255, 0, 0], 'hex')).toBe('#ff0000')
    // The values of the examples in CSS Color 4.
    expect(write([255, 0, 0], 'oklch')).toBe('oklch(0.628 0.2577 29.23)')
    expect(write([255, 255, 255], 'oklch')).toBe('oklch(1 0 0)')
    expect(write([128, 128, 128], 'oklch')).toMatch(/^oklch\(0\.\d+ 0 0\)$/)
  })

  it('are read in the forms people write', () => {
    expect(parse(' #ABC ')).toEqual([170, 187, 204])
    expect(parse('rgb(1, 2, 3)')).toEqual([1, 2, 3])
    expect(parse('rgb(1 2 3)')).toEqual([1, 2, 3])
    expect(parse('oklch(62.8% 0.2577 29.23deg)')).toEqual([255, 0, 0])
    expect(parse('rgb(.4 2.5e1 +3)')).toEqual([0, 25, 3])
    const odd = ['rgb(1.2.3 4 5)', 'rgb(. 4 5)', 'oklch(0.5 0..1 20)']
    for (const none of ['', '#ab', '#12345', 'rgb(1 2)', 'oklch(1 2)', 'red', ...odd])
      expect(parse(none)).toBeNull()
  })

  it('know how well they can be told apart', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21)
    expect(contrast([255, 255, 255], [0, 0, 0])).toBeCloseTo(21)
    expect(contrast([118, 118, 118], [255, 255, 255])).toBeCloseTo(4.54, 1)
  })
})
