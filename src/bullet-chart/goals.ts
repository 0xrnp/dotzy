import type { ChartSeries } from '../chart/model'
import { numberOf, uniqueKeys, writer } from '../plot/read'

export interface BulletRange {
  /** Its name, such as `poor`. */
  label: string
  /**
   * Where it ends. The next one begins there, and a value right on it counts for the better of the
   * two. The last one can go without, and then reaches to the end of the scale.
   */
  to?: number | undefined
}

export interface BulletRow {
  /** Tells which row is the same one later. Its label if left out. */
  id?: string | undefined
  /** What is measured, and in what when `format` does not say it. */
  label: string
  /** What was reached. One that is not a finite number is missing. */
  value: number | null | undefined
  /** What should be reached. */
  target?: number | null | undefined
  /** From the lowest numbers to the highest. Up to 5 can be told apart. */
  ranges?: readonly BulletRange[] | undefined
  /** Where the scale begins. Zero if left out, or the lowest number when that is below zero. */
  min?: number | undefined
  /** Where the scale ends. A value beyond it breaks off there. */
  max?: number | undefined
  /** Writes the numbers of this row. */
  format?: ((value: number) => string) | undefined
  /** Less is better, as for costs or waiting. The target is then the most that is allowed. */
  lessIsBetter?: boolean | undefined
  color?: ChartSeries['color']
  /** Damage, and nothing else: a missed target alone is none. */
  signal?: 'strained' | 'failed' | 'down' | undefined
}

export interface Span {
  key: string
  label: string
  /** Along the scale, from 0 to 1. */
  from: number
  to: number
  /** The number it ends at. */
  end: number
  /** Pixels between its dots. The worst range has them closest together. */
  gap: number
}

export interface Goal {
  key: string
  row: BulletRow
  value: number | null
  target: number | null
  /** How far the value is above the target. `null` when one of them is missing. */
  above: number | null
  met: boolean | null
  /** The names of its ranges from the worst to the best. */
  names: readonly string[]
  spans: readonly Span[]
  /** The name of the range that the value is in. */
  range: string | null
  bar: { from: number; to: number } | null
  /** The value is outside the scale. */
  beyond: 'start' | 'end' | null
  mark: number | null
  /** Where zero is, when the scale goes to both sides of it. */
  zero: number | null
  write: (value: number) => string
}

/** Rows that are drawn at most. */
export const MOST = 200
const CLOSE = 4
const FAR = 10

/** Of a range, by its place among all from the worst to the best. */
export const gapOf = (rank: number, count: number) =>
  Math.round(CLOSE + (rank * (FAR - CLOSE)) / Math.max(1, count - 1))

/** Enough digits to tell two numbers of this scale apart. */
const digitsOf = (size: number) =>
  Math.min(12, Math.max(2, 2 - Math.floor(Math.log10(size || 1) + 1e-9)))

function readGoal(
  row: BulletRow,
  key: string,
  locale: string | undefined,
  format: ((value: number) => string) | undefined,
): Goal {
  const value = numberOf(row.value)
  const target = numberOf(row.target)
  const less = row.lessIsBetter === true

  const given = row.ranges ?? []
  const ranges = given
    .map(({ label, to }, i) => {
      const last = i === given.length - 1 && to === undefined
      return { label, end: last ? Number.POSITIVE_INFINITY : numberOf(to) }
    })
    .filter((range): range is { label: string; end: number } => range.end !== null)
    .sort((a, b) => (a.end === b.end ? 0 : a.end - b.end))
  const ends = ranges.map(({ end }) => end).filter(Number.isFinite)

  const known = [value, target].filter((number) => number !== null)
  const low = numberOf(row.min) ?? Math.min(0, ...known)
  const high = numberOf(row.max) ?? Math.max(0, ...known, ...ends)
  // A target that cannot be seen would say nothing, so the scale always reaches it.
  const min = Math.min(low, target ?? low)
  const top = Math.max(high, target ?? high)
  const max = top > min ? top : Math.max(min + 1, 0)
  const place = (number: number) =>
    Math.min(1, Math.max(0, number / (max - min) - min / (max - min)))

  const base = place(0)
  const at = value === null ? null : place(value)
  const inside = (end: number) => value !== null && (less ? value <= end : value < end)
  const found =
    value === null ? undefined : (ranges.find(({ end }) => inside(end)) ?? ranges.at(-1))

  const names = ranges.map(({ label }) => label)
  const keys = uniqueKeys(names)
  const spans = ranges.map(({ label, end }, i): Span => {
    const before = ranges[i - 1]
    const rank = less ? ranges.length - 1 - i : i
    return {
      key: keys[i] ?? label,
      label,
      from: before ? place(before.end) : 0,
      to: Number.isFinite(end) ? place(end) : 1,
      end: Number.isFinite(end) ? end : max,
      gap: gapOf(rank, ranges.length),
    }
  })

  // 0.1 + 0.2 reaches a target of 0.3.
  const noise = 1e-9 * Math.max(Math.abs(value ?? 0), Math.abs(target ?? 0))
  const apart = value === null || target === null ? null : value - target
  const above = apart !== null && Math.abs(apart) <= noise ? 0 : apart
  return {
    key,
    row,
    value,
    target,
    above,
    met: above === null ? null : less ? above <= 0 : above >= 0,
    names: less ? names.toReversed() : names,
    spans,
    range: found?.label ?? null,
    bar: at === null ? null : { from: Math.min(base, at), to: Math.max(base, at) },
    beyond: value === null ? null : value > max ? 'end' : value < min ? 'start' : null,
    mark: target === null ? null : place(target),
    zero: min < 0 && max > 0 ? base : null,
    write: row.format ?? format ?? writer(locale, digitsOf(max - min)),
  }
}

export function readGoals(
  rows: readonly BulletRow[],
  locale: string | undefined,
  format?: ((value: number) => string) | undefined,
): Goal[] {
  const drawn = rows.slice(0, MOST)
  const keys = uniqueKeys(drawn.map(({ id, label }) => id ?? label))
  return drawn.map((row, i) => readGoal(row, keys[i] ?? row.label, locale, format))
}

/** The names from the worst to the best, when all rows that have ranges use the same ones. */
export function sharedNames(goals: readonly Goal[]): readonly string[] {
  const all = goals.filter(({ names }) => names.length > 0).map(({ names }) => names)
  const [first = []] = all
  return all.every((names) => names.join('\n') === first.join('\n')) ? first : []
}
