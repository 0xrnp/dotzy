import { describe, expect, it } from 'vitest'
import {
  type BitCount,
  type BitKind,
  binaryOf,
  groupsOf,
  hexOf,
  misfit,
  numberOf,
  operate,
  partsOf,
  patternOf,
  type Shape,
} from './bits'

const byte = (kind: BitKind = 'unsigned'): Shape => ({ bits: 8, kind })
const float: Shape = { bits: 32, kind: 'float' }

describe('patternOf and numberOf', () => {
  it.each([
    [8, Int8Array, Uint8Array],
    [16, Int16Array, Uint16Array],
    [32, Int32Array, Uint32Array],
  ] as const)('hold numbers of %i bits as a computer does', (bits: BitCount, Signed, Unsigned) => {
    const top = 2 ** (bits - 1)
    for (const value of [0, 1, 5, -1, -5, top - 1, top, -top, 2 * top - 1, 2 * top, 3 * top + 7]) {
      const pattern = patternOf(value, { bits, kind: 'signed' })
      expect(pattern).toBe(new Unsigned([value])[0])
      expect(numberOf(pattern, { bits, kind: 'signed' })).toBe(new Signed([value])[0])
      expect(numberOf(pattern, { bits, kind: 'unsigned' })).toBe(pattern)
    }
  })

  it('holds floats, with their zero below zero and what is no number', () => {
    expect(hexOf(patternOf(0.1, float), 32)).toBe('0x3DCCCCCD')
    expect(numberOf(0x3dcccccd, float)).toBe(Math.fround(0.1))
    expect(Object.is(numberOf(0x80000000, float), -0)).toBe(true)
    expect(numberOf(0x7f800000, float)).toBe(Number.POSITIVE_INFINITY)
    expect(numberOf(0x7f800001, float)).toBeNaN()
  })

  it('says what does not fit', () => {
    expect([0, 255, 256, -1, 1.5, Number.NaN].map((value) => misfit(value, byte()))).toEqual([
      undefined,
      undefined,
      'does not fit in 8 bits',
      'does not fit in 8 bits',
      'is not a whole number',
      'is not a whole number',
    ])
    expect([-128, -129, 127, 128].map((value) => Boolean(misfit(value, byte('signed'))))).toEqual([
      false,
      true,
      false,
      true,
    ])
    expect(misfit('7', byte())).toBe('is not a number')
    expect(misfit(Number.NaN, float)).toBeUndefined()
    expect(patternOf(Number.NaN, byte())).toBe(0)
  })
})

describe('partsOf', () => {
  it.each([0.1, -6.25, 1, 3.4028234663852886e38, 1.401298464324817e-45, 0, 1e-39])(
    'puts %d together again',
    (value) => {
      const { negative, factor, power, special } = partsOf(patternOf(value, float))
      expect(special).toBeUndefined()
      expect((negative ? -1 : 1) * factor * 2 ** power).toBe(Math.fround(value) + 0)
    },
  )

  it('knows infinity and what is no number', () => {
    expect(partsOf(0xff800000)).toMatchObject({ negative: true, special: 'infinite' })
    expect(partsOf(0x7fc00000).special).toBe('nan')
  })
})

describe('operate', () => {
  const run = (op: Parameters<typeof operate>[0], from: number[], by = 0, shape = byte()) =>
    operate(op, from, by, shape)

  it('combines bits', () => {
    expect(run('AND', [0b1100, 0b1010]).pattern).toBe(0b1000)
    expect(run('OR', [0b1100, 0b1010]).pattern).toBe(0b1110)
    expect(run('XOR', [0b1100, 0b1010]).pattern).toBe(0b0110)
    expect(run('NOT', [0b1100]).pattern).toBe(0b11110011)
    expect(run('NOT', [0], 0, { bits: 32, kind: 'unsigned' }).pattern).toBe(0xffffffff)
  })

  it('shifts, and brings in the sign of a signed number from the left', () => {
    expect(run('<<', [0b10000001], 1).pattern).toBe(0b10)
    expect(run('>>', [0b10000001], 1).pattern).toBe(0b01000000)
    expect(run('>>', [0b10000001], 1, byte('signed')).pattern).toBe(0b11000000)
    expect(run('>>', [0b10000001], 8, byte('signed')).pattern).toBe(0b11111111)
    expect(run('<<', [255], 8).pattern).toBe(0)
    expect(run('<<', [255], 0).pattern).toBe(255)
  })

  it('adds like a computer, and tells where it carried', () => {
    expect(run('+', [0b0110, 0b0011])).toEqual({ pattern: 9, carried: 0b1100, overflow: false })
    for (let a = 0; a < 256; a += 7)
      for (let b = 0; b < 256; b += 5) {
        const sum = run('+', [a, b])
        expect(sum.pattern).toBe((a + b) % 256)
        expect(sum.overflow).toBe(a + b > 255)
        const signed = numberOf(a, byte('signed')) + numberOf(b, byte('signed'))
        expect(run('+', [a, b], 0, byte('signed')).overflow).toBe(signed < -128 || signed > 127)
      }
    const wide = run('+', [0xffffffff, 1], 0, { bits: 32, kind: 'unsigned' })
    expect(wide).toEqual({ pattern: 0, carried: 0xfffffffe, overflow: true })
  })
})

it('groups places from the left, and writes long numbers in parts', () => {
  expect(groupsOf(float).map(({ length }) => length)).toEqual([1, 8, 7, 8, 8])
  expect(groupsOf({ bits: 16, kind: 'signed' }).flat()).toEqual(
    Array.from({ length: 16 }, (_, i) => 15 - i),
  )
  expect(binaryOf(5, 16)).toBe('0000 0000 0000 0101')
  expect(hexOf(10, 16)).toBe('0x000A')
})
