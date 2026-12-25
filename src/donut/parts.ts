import type { ChartSeries } from '../chart'
import type { Tone } from '../engine/wire'

export interface DonutPart extends ChartSeries {
  /** Not a number, or below zero, is a missing value. It takes no room. */
  value: number | null | undefined
}

/** A part of the ring, or `other` for the small ones together. */
export interface Slice {
  key: string
  label: string
  value: number
  /** Share of the whole, from 0 to 1. */
  share: number
  /** Where it lies on the ring, in shares of a turn from the top. */
  from: number
  to: number
  /** Which lanes of dots it has. */
  look: number
  part: DonutPart | null
}

/** More than this cannot be told apart, so the smallest go together. */
const MOST = 6
export const OTHER = MOST

export const numberOf = ({ value }: DonutPart) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

/** A key that is there twice would make two parts one. */
export function keyed(parts: readonly DonutPart[]): { part: DonutPart; key: string }[] {
  const seen = new Map<string, number>()
  return parts.map((part) => {
    const times = seen.get(part.key) ?? 0
    seen.set(part.key, times + 1)
    return { part, key: times === 0 ? part.key : `${part.key} ${times}` }
  })
}

/** In the order given. The largest keep their place when there are too many. */
export function readParts(
  parts: readonly DonutPart[],
  otherLabel: (count: number) => string,
): { slices: Slice[]; total: number } {
  const known = keyed(parts).flatMap(({ part, key }) => {
    const value = numberOf(part)
    return value === null ? [] : [{ part, key, value }]
  })
  const total = known.reduce((sum, { value }) => sum + value, 0)
  const largest = new Set(
    known
      .toSorted((a, b) => b.value - a.value)
      .slice(0, MOST)
      .map(({ part }) => part),
  )
  const small = known.filter(({ part }) => !largest.has(part))
  const [only] = small
  const shown: Pick<Slice, 'key' | 'label' | 'value' | 'look' | 'part'>[] = known
    .filter(({ part }) => largest.has(part))
    .map(({ part, key, value }, look) => ({ key, label: part.label, value, look, part }))
  if (only) {
    shown.push({
      key: 'dz-other',
      label: small.length === 1 ? only.part.label : otherLabel(small.length),
      value: small.reduce((sum, { value }) => sum + value, 0),
      look: OTHER,
      part: null,
    })
  }
  let at = 0
  const slices = shown.map((slice): Slice => {
    const share = total > 0 ? slice.value / total : 0
    const from = at
    at += share
    return { ...slice, share, from, to: at }
  })
  return { slices, total }
}

/** The colours of the lines in a `Chart`, in the same order, and one more. */
const COLORS: readonly (Tone | undefined)[] = [
  undefined,
  'series2',
  'series3',
  'series4',
  'series5',
  'var(--dz-keyword)',
  'var(--dz-quiet)',
]

export function colorOf({ part, look }: Slice): Tone | undefined {
  const { color, signal } = part ?? {}
  const works = signal === 'live' || signal === 'busy' || signal === 'done'
  return color ?? (look === 0 && works ? signal : COLORS[look])
}
