import { valueAxis } from '../chart/scale'
import { percentile } from '../histogram/bins'
import { numberOf, uniqueKeys } from '../plot/read'

/** Every single value of a group, in any order. What is not a finite number is left out. */
export interface BoxPlotValues {
  /** Its name. */
  label: string
  values: readonly (number | null | undefined)[]
}

/** A group whose numbers are known already. In another order than from small to large they are missing. */
export interface BoxPlotSummary {
  /** Its name. */
  label: string
  /** Where the lower whisker ends. */
  min: number
  /** A quarter of the values are below it. */
  q1: number
  median: number
  /** A quarter of the values are above it. */
  q3: number
  /** Where the upper whisker ends. */
  max: number
  /** Values beyond the whiskers. One that is not beyond them is left out. */
  outliers?: readonly number[] | undefined
  /** How many values there were. */
  count?: number | undefined
}

export type BoxPlotGroup = BoxPlotValues | BoxPlotSummary

export interface Box {
  low: number
  q1: number
  median: number
  q3: number
  high: number
  /** Smallest first. */
  outliers: Float64Array
  /** `null` when a summary does not say. */
  count: number | null
}

export interface BoxRow {
  key: string
  label: string
  /** `null` when there is no number in it. */
  box: Box | null
}

export interface BoxModel {
  rows: readonly BoxRow[]
  ticks: readonly number[]
  /** From a value to its place along the axis, from 0 to 1. */
  place: (value: number) => number
  empty: boolean
  /** How many groups are left out. */
  hidden: number
  /** Of all groups that are drawn. */
  outliers: number
}

/** Groups that are drawn at most. */
export const MOST = 200
/** Room for a box that can still be read, in pixels. */
const NARROWEST = 14
const TICKS = 4
/** A whisker reaches to the last value that is no further from the box than this many times its length. */
const REACH = 1.5

export const groupsFor = (width: number) =>
  Math.min(MOST, Math.max(1, Math.floor(width / NARROWEST)))

const sortedOf = (values: readonly unknown[]): Float64Array => {
  const sorted = new Float64Array(values.length)
  let count = 0
  for (const value of values) {
    const number = numberOf(value)
    if (number !== null) sorted[count++] = number
  }
  return sorted.subarray(0, count).sort()
}

/**
 * Quartiles lie between the two closest values, by how near they are, with the smallest value at 0%
 * and the largest at 100%. Excel's `QUARTILE.INC`, NumPy and R do the same unless told otherwise.
 */
export function readValues(values: readonly unknown[]): Box | null {
  const sorted = sortedOf(values)
  const count = sorted.length
  if (count === 0) return null
  const q1 = percentile(sorted, 25)
  const q3 = percentile(sorted, 75)
  const reach = (q3 - q1) * REACH
  let first = 0
  while (first < count - 1 && (sorted[first] ?? 0) < q1 - reach) first++
  let last = count - 1
  while (last > first && (sorted[last] ?? 0) > q3 + reach) last--
  const outliers = new Float64Array(first + count - 1 - last)
  outliers.set(sorted.subarray(0, first))
  outliers.set(sorted.subarray(last + 1), first)
  return {
    // With few values a quartile can lie beyond the last value inside. The whisker has no length then.
    low: Math.min(q1, sorted[first] ?? q1),
    q1,
    median: percentile(sorted, 50),
    q3,
    high: Math.max(q3, sorted[last] ?? q3),
    outliers,
    count,
  }
}

function readSummary(group: BoxPlotSummary): Box | null {
  const { min, q1, median, q3, max, outliers = [], count } = group
  const five = [min, q1, median, q3, max].map(numberOf)
  const [low, a, middle, b, high] = five
  if (low == null || a == null || middle == null || b == null || high == null) return null
  if (low > a || a > middle || middle > b || b > high) return null
  const known = numberOf(count)
  return {
    low,
    q1: a,
    median: middle,
    q3: b,
    high,
    outliers: sortedOf(outliers).filter((value) => value < low || value > high),
    count: known !== null && known >= 0 ? known : null,
  }
}

export function readBoxes(groups: readonly BoxPlotGroup[], most: number, far: boolean): BoxModel {
  const drawn = groups.slice(0, most)
  const keys = uniqueKeys(drawn.map(({ label }) => String(label)))
  let low = Number.POSITIVE_INFINITY
  let high = Number.NEGATIVE_INFINITY
  let outliers = 0
  const rows = drawn.map((group, i): BoxRow => {
    const box = 'values' in group ? readValues(group.values) : readSummary(group)
    if (box) {
      outliers += box.outliers.length
      low = Math.min(low, box.low, (far ? box.outliers[0] : undefined) ?? box.low)
      high = Math.max(high, box.high, (far ? box.outliers.at(-1) : undefined) ?? box.high)
    }
    return { key: keys[i] ?? String(i), label: String(group.label), box }
  })
  const empty = low > high
  const axis = empty ? { min: 0, max: 1, ticks: [] } : valueAxis(low, high, TICKS)
  const { min, max, ticks } = axis
  return {
    rows,
    ticks,
    place: (value) => (max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0),
    empty,
    hidden: groups.length - drawn.length,
    outliers,
  }
}

/** From one dot to the next, in pixels. */
const APART = 6

export interface Dots {
  /** One for each group: places in pixels, along the axis and to the side of the middle. */
  groups: readonly (readonly (readonly [along: number, aside: number])[])[]
  /** How many values a dot stands for at most. */
  each: number
}

/**
 * Outliers that lie together stand beside each other, so that many are wide and not black. When
 * there is no room for one dot each, a dot stands for several.
 */
export function dotsFor({ rows, place }: BoxModel, length: number, room: number): Dots {
  const beside = Math.max(1, Math.floor(room / APART))
  let most = 0
  const counts = rows.map(({ box }) => {
    /** By how many steps they are beyond the end of a whisker, so that none lies on it. */
    const cells = new Map<number, number>()
    if (!box) return cells
    const [low, high] = [place(box.low), place(box.high)]
    for (const value of box.outliers) {
      const at = place(value)
      const steps =
        value > box.high
          ? Math.floor(((at - high) * length) / APART)
          : -1 - Math.floor(((low - at) * length) / APART)
      const count = (cells.get(steps) ?? 0) + 1
      cells.set(steps, count)
      if (count > most) most = count
    }
    return cells
  })
  const each = Math.max(1, Math.ceil(most / beside))
  return {
    each,
    groups: rows.map(({ box }, i) =>
      [...(counts[i] ?? [])].flatMap(([steps, count]) => {
        const end = place((steps < 0 ? box?.low : box?.high) ?? 0) * length
        const dots = Math.ceil(count / each)
        return Array.from(
          { length: dots },
          (_, k) => [end + (steps + 0.5) * APART, (k - (dots - 1) / 2) * APART] as const,
        )
      }),
    ),
  }
}
