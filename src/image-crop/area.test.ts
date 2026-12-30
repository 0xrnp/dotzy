import { describe, expect, it } from 'vitest'
import {
  type CropArea,
  clean,
  cropStyle,
  limitsOf,
  moved,
  resized,
  type Side,
  settle,
} from './area'

const PHOTO = { width: 1200, height: 800 }
const shape = ({ width, height }: CropArea, photo = PHOTO) =>
  (width * photo.width) / (height * photo.height)
const inside = ({ x, y, width, height }: CropArea) =>
  x >= 0 && y >= 0 && x + width <= 1.000002 && y + height <= 1.000002 && width > 0 && height > 0

describe('settle', () => {
  it('begins as large as it can be, in the middle', () => {
    expect(settle(null, limitsOf(PHOTO, undefined, 0))).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(settle(null, limitsOf(PHOTO, 1, 0))).toEqual({
      x: 0.166667,
      y: 0,
      width: 0.666667,
      height: 1,
    })
    expect(shape(settle(null, limitsOf(PHOTO, 16 / 9, 0)))).toBeCloseTo(16 / 9, 4)
  })

  it('leaves what fits as it is, however often it is stored', () => {
    for (const aspect of [undefined, 1, 16 / 9, 0.3]) {
      const limits = limitsOf(PHOTO, aspect, 77)
      const once = settle({ x: 0.1, y: 0.2, width: 1 / 3, height: 0.61 }, limits)
      expect(settle(once, limits)).toEqual(once)
      expect(settle(settle(null, limits), limits)).toEqual(settle(null, limits))
    }
  })

  it('brings one from elsewhere back into the picture', () => {
    const limits = limitsOf(PHOTO, 1, 300)
    for (const area of [
      { x: 3, y: -2, width: 0.2, height: 0.3 },
      { x: 0.9, y: 0.9, width: 5, height: 5 },
      { x: 0.5, y: 0.5, width: 0.001, height: 0.9 },
    ]) {
      const fits = settle(area, limits)
      expect(inside(fits)).toBe(true)
      expect(shape(fits)).toBeCloseTo(1, 3)
      expect(fits.width * PHOTO.width).toBeGreaterThanOrEqual(299.9)
    }
  })

  it('takes a small picture whole, and no notice of numbers that are none', () => {
    const small = { width: 90, height: 60 }
    expect(settle(null, limitsOf(small, 1, 500))).toMatchObject({ height: 1 })
    expect(limitsOf(PHOTO, Number.NaN, Number.NaN)).toEqual(limitsOf(PHOTO, undefined, 0))
    expect(limitsOf(PHOTO, 0, -5)).toEqual(limitsOf(PHOTO, undefined, 0))
    expect(clean({ x: 0, y: 0, width: Number.NaN, height: 1 })).toBeNull()
    expect(clean({ x: 0, y: 0, width: 0, height: 1 })).toBeNull()
    expect(clean({} as CropArea)).toBeNull()
  })
})

describe('changing it', () => {
  const area = { x: 0.3, y: 0.3, width: 0.2, height: 0.3 }

  it('moves without leaving the picture or changing its size', () => {
    expect(moved(area, 0.1, -0.1)).toEqual({ ...area, x: 0.4, y: 0.2 })
    expect(moved(area, 9, -9)).toEqual({ ...area, x: 0.8, y: 0 })
  })

  it('never leaves, never flips and keeps its shape, whichever side is pulled wherever', () => {
    const sides: Side[] = [-1, 0, 1]
    const photos = [PHOTO, { width: 4000, height: 100 }, { width: 20, height: 900 }]
    for (const photo of photos) {
      for (const aspect of [undefined, 1, 16 / 9]) {
        for (const minSize of [0, 60]) {
          const limits = limitsOf(photo, aspect, minSize)
          const from = settle({ x: 0.3, y: 0.3, width: 0.2, height: 0.3 }, limits)
          for (const a of sides) {
            for (const b of sides) {
              for (const dx of [-5, -0.3, 0, 0.1, 5]) {
                for (const dy of [-5, -0.1, 0, 0.3, 5]) {
                  const next = resized(from, [a, b], [dx, dy], limits)
                  expect(inside(next)).toBe(true)
                  if (aspect) expect(shape(next, photo) / aspect).toBeCloseTo(1, 2)
                  // The side that is not held stays where it was.
                  if (a > 0) expect(next.x).toBeCloseTo(from.x, 5)
                  if (a < 0) expect(next.x + next.width).toBeCloseTo(from.x + from.width, 5)
                  if (b > 0) expect(next.y).toBeCloseTo(from.y, 5)
                  if (b < 0) expect(next.y + next.height).toBeCloseTo(from.y + from.height, 5)
                }
              }
            }
          }
        }
      }
    }
  })

  it('keeps to the smallest size, and does not jump if it was smaller', () => {
    const limits = limitsOf(PHOTO, 1, 120)
    const next = resized(area, [1, 1], [-9, -9], limits)
    expect(next.width * PHOTO.width).toBeCloseTo(120, 0)
    const tiny = { x: 0.5, y: 0.5, width: 0.01, height: 0.015 }
    expect(resized(tiny, [1, 1], [0, 0], limitsOf(PHOTO, 1, 0))).toEqual(tiny)
  })
})

it('shows one part with CSS alone, and all of it without one', () => {
  expect(cropStyle({ x: 0.25, y: 0.1, width: 0.5, height: 0.4 })).toMatchObject({
    width: '200%',
    height: 'auto',
    transform: 'translate(-25%, -10%)',
  })
  expect(cropStyle(null)).toMatchObject({ width: '100%', transform: 'translate(0%, 0%)' })
})
