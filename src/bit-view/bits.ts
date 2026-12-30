export type BitCount = 8 | 16 | 32
/**
 * How bits are read. In `signed` the top one counts less than nothing. `float` has 32 bits: a sign,
 * an exponent and a fraction.
 */
export type BitKind = 'unsigned' | 'signed' | 'float'
export type BitOperation = 'AND' | 'OR' | 'XOR' | 'NOT' | '<<' | '>>' | '+'
export type BitField = 'sign' | 'exponent' | 'fraction'

/** Bits of a pattern, which is a whole number from 0 up, whatever the bits mean. */
export interface Shape {
  bits: BitCount
  kind: BitKind
}

const SIGN = 31
const FRACTION = 23
export const BIAS = 127

export const bitAt = (pattern: number, place: number) => ((pattern >>> place) & 1) === 1
const cut = (pattern: number, bits: number) =>
  bits === 32 ? pattern >>> 0 : (pattern & (2 ** bits - 1)) >>> 0
/** Puts a pattern together, place by place. */
const build = (bits: number, isOn: (place: number) => boolean) => {
  let pattern = 0
  for (let place = 0; place < bits; place++) if (isOn(place)) pattern += 2 ** place
  return pattern
}

const memory = () => new DataView(new ArrayBuffer(4))

/** The bits of a number. Those that do not fit are cut off, as a computer does it. */
export function patternOf(value: number, { bits, kind }: Shape): number {
  if (kind === 'float') {
    const view = memory()
    view.setFloat32(0, value)
    return view.getUint32(0)
  }
  // Also right for what is too large for the operators of 32 bits.
  const whole = Number.isFinite(value) ? Math.trunc(value) % 2 ** 32 : 0
  return cut(whole, bits)
}

export function numberOf(pattern: number, { bits, kind }: Shape): number {
  if (kind === 'float') {
    const view = memory()
    view.setUint32(0, pattern)
    return view.getFloat32(0)
  }
  return kind === 'signed' && bitAt(pattern, bits - 1) ? pattern - 2 ** bits : pattern
}

/** Why a number cannot be shown as it is, or nothing. */
export function misfit(value: unknown, { bits, kind }: Shape): string | undefined {
  if (typeof value !== 'number') return 'is not a number'
  if (kind === 'float') return undefined
  if (!Number.isInteger(value)) return 'is not a whole number'
  const [low, high] = kind === 'signed' ? [-(2 ** (bits - 1)), 2 ** (bits - 1)] : [0, 2 ** bits]
  return value < low || value >= high ? `does not fit in ${bits} bits` : undefined
}

export const fieldOf = (place: number): BitField =>
  place === SIGN ? 'sign' : place >= FRACTION ? 'exponent' : 'fraction'

export interface Worth {
  /** 2 to the power of this, times `sign`. */
  power: number
  sign: 1 | -1
}

/** What a bit adds when it is 1: to the number, or to its own field of a float. */
export function worthOf(place: number, { bits, kind }: Shape): Worth | undefined {
  if (kind !== 'float')
    return { power: place, sign: kind === 'signed' && place === bits - 1 ? -1 : 1 }
  if (place === SIGN) return undefined
  return { power: place - FRACTION, sign: 1 }
}

export interface FloatParts {
  negative: boolean
  /** As it is stored, from 0 to 255. */
  exponent: number
  /** What is multiplied, from 0 up to 2. */
  factor: number
  /** 2 to the power of this. */
  power: number
  special: 'infinite' | 'nan' | undefined
}

export function partsOf(pattern: number): FloatParts {
  const exponent = (pattern >>> FRACTION) & 255
  const fraction = (pattern & (2 ** FRACTION - 1)) / 2 ** FRACTION
  return {
    negative: bitAt(pattern, SIGN),
    exponent,
    // The smallest numbers do without the 1 that all others have in front.
    factor: exponent === 0 ? fraction : 1 + fraction,
    power: Math.max(1, exponent) - BIAS,
    special: exponent < 255 ? undefined : fraction === 0 ? 'infinite' : 'nan',
  }
}

export interface Outcome {
  pattern: number
  /** The places that a 1 was carried to, for `+`. */
  carried: number
  /** The sum needs one bit more than there is. */
  overflow: boolean
}

export function operate(
  op: BitOperation,
  [a = 0, b = 0]: readonly number[],
  by: number,
  { bits, kind }: Shape,
): Outcome {
  const only = (pattern: number): Outcome => ({ pattern, carried: 0, overflow: false })
  switch (op) {
    case 'AND':
      return only(cut(a & b, bits))
    case 'OR':
      return only(cut(a | b, bits))
    case 'XOR':
      return only(cut(a ^ b, bits))
    case 'NOT':
      return only(cut(~a, bits))
    case '<<':
      return only(build(bits, (place) => place >= by && bitAt(a, place - by)))
    case '>>':
      // A negative number stays negative: its sign comes in from the left.
      return only(
        build(bits, (place) =>
          place + by < bits ? bitAt(a, place + by) : kind === 'signed' && bitAt(a, bits - 1),
        ),
      )
    case '+': {
      let carry = false
      let carried = 0
      const pattern = build(bits, (place) => {
        if (carry) carried += 2 ** place
        const ones = Number(bitAt(a, place)) + Number(bitAt(b, place)) + Number(carry)
        carry = ones > 1
        return ones % 2 === 1
      })
      const intoTop = bitAt(carried, bits - 1)
      return { pattern, carried, overflow: kind === 'signed' ? intoTop !== carry : carry }
    }
  }
}

/** From the left: for a float its three fields, for a whole number bytes. No part is over 8 long. */
export function groupsOf({ bits, kind }: Shape): number[][] {
  const down = (from: number, to: number) =>
    Array.from({ length: from - to + 1 }, (_, i) => from - i)
  if (kind === 'float') return [[SIGN], down(30, 23), down(22, 16), down(15, 8), down(7, 0)]
  return Array.from({ length: bits / 8 }, (_, i) => down(bits - 8 * i - 1, bits - 8 * i - 8))
}

export const hexOf = (pattern: number, bits: number) =>
  `0x${pattern
    .toString(16)
    .toUpperCase()
    .padStart(bits / 4, '0')}`
/** In fours, so a long one can be read and can go on in the next line. */
export const binaryOf = (pattern: number, bits: number) =>
  pattern
    .toString(2)
    .padStart(bits, '0')
    .replace(/(?<=.)(?=(?:.{4})+$)/g, ' ')
