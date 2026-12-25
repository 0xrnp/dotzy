import type { Signal } from '../engine/signal'

/** Larger than this cannot be added up or drawn without losing the rest of the picture. */
const MOST = 1e300

/** Reads a field of the page's own object, which may be missing or throw. */
export function field(row: unknown, key: string): unknown {
  try {
    return typeof row === 'object' && row !== null ? Reflect.get(row, key) : undefined
  } catch {
    return undefined
  }
}

/** A field that is text. A number is written out, and anything else is missing. */
export function textAt(row: unknown, key: string): string | undefined {
  const value = field(row, key)
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
}

const SIGNALS: Readonly<Record<Signal, true>> = {
  idle: true,
  lit: true,
  live: true,
  busy: true,
  done: true,
  strained: true,
  failed: true,
  down: true,
  open: true,
}
const isSignal = (text: string): text is Signal => Object.hasOwn(SIGNALS, text)

/** The `signal` of a row, when it is one that there is. */
export function signalAt(row: unknown): Signal | undefined {
  const text = textAt(row, 'signal')
  return text !== undefined && isSignal(text) ? text : undefined
}

export const numberOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MOST, Math.max(-MOST, value))
    : null

/** For parts of a whole, where less than nothing is a mistake. */
export const amountOf = (value: unknown): number | null => {
  const number = numberOf(value)
  return number === null || number < 0 ? null : number
}

/** Makes keys that are there twice differ, or two things would be one. */
export function uniqueKeys(keys: readonly string[]): string[] {
  const seen = new Map<string, number>()
  return keys.map((key) => {
    const times = seen.get(key) ?? 0
    seen.set(key, times + 1)
    return times === 0 ? key : `${key} ${times}`
  })
}

/** Only the fields that are asked for, so that nothing after this meets the page's own objects. */
export function plainRows(data: readonly unknown[], keys: readonly string[]): object[] {
  return data.flatMap((row) =>
    typeof row === 'object' && row !== null
      ? [Object.fromEntries(keys.map((key) => [key, field(row, key)]))]
      : [],
  )
}

/** Writes numbers. One with more than 15 digits is written as a power of ten, or it fills the page. */
export function writer(locale: string | undefined, digits = 2): (value: number) => string {
  const usual = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })
  const huge = new Intl.NumberFormat(locale, {
    notation: 'scientific',
    maximumFractionDigits: 2,
  })
  return (value) => (Math.abs(value) >= 1e15 ? huge : usual).format(value)
}

/** For an axis, where a million is `1M`. */
export function shortWriter(locale: string | undefined, digits = 2): (value: number) => string {
  const long = writer(locale, digits)
  const short = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 })
  return (value) => {
    const size = Math.abs(value)
    return size >= 1e5 && size < 1e15 ? short.format(value) : long(value)
  }
}

/** The smallest share that is written out. */
const LEAST = 0.001
/** From here on a share is written as a power of ten, or it fills the page. */
const HUGE = 1e7
/** Writes shares, and never says 0% of something that is there. */
export function shareWriter(locale: string | undefined): (share: number) => string {
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const huge = new Intl.NumberFormat(locale, {
    style: 'percent',
    notation: 'scientific',
    maximumFractionDigits: 2,
  })
  return (share) => {
    if (share > 0 && share < LEAST) return `< ${percent.format(LEAST)}`
    return (share >= HUGE ? huge : percent).format(share)
  }
}
