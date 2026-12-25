import type { CSSProperties } from 'react'
import { markOf } from '../chart/marks'
import type { ChartSeries } from '../chart/model'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'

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
/** Writes shares, and never says 0% of something that is there. */
export function shareWriter(locale: string | undefined): (share: number) => string {
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  return (share) =>
    share > 0 && share < LEAST ? `< ${percent.format(LEAST)}` : percent.format(share)
}

/** The attributes and the colour of an area with the pattern of its place in the list. */
export function lookOf(index: number, one: Pick<ChartSeries, 'color' | 'signal'> = {}) {
  const { color, signal } = one
  const works = signal === 'live' || signal === 'busy' || signal === 'done'
  // The first one has the colour of what it says, as in a `Chart`.
  const tone: Tone | undefined = color ?? (markOf(index) === 0 && works ? signal : undefined)
  return {
    'data-look': markOf(index),
    'data-signal': signal,
    style: tone ? ({ '--dz-plot-tone': cssColor(tone) } as CSSProperties) : undefined,
  }
}

export const isDamage = (signal: Signal | undefined) =>
  signal === 'strained' || signal === 'failed' || signal === 'down'
