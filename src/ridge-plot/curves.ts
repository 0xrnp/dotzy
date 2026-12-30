import { numberTicks, valueAxis } from '../chart/scale'
import { pointAt, runs, smooth } from '../chart/shape'
import type { Point } from '../engine/geometry'
import { percentile } from '../histogram/bins'
import { numberOf, uniqueKeys } from '../plot/read'

/** A row whose curve is known already. */
export interface RidgePlotCurve {
  /** Its name. */
  label: string
  /** The height at evenly spaced places along the axis. What is not a finite number is a gap. */
  curve: readonly (number | null | undefined)[]
}

/** A row of single values, which are turned into a curve that shows where most of them are. */
export interface RidgePlotValues {
  /** Its name. */
  label: string
  /** In any order. What is not a finite number is left out. */
  values: readonly (number | null | undefined)[]
}

/** A place along the axis that is read, or a stretch of it. */
export interface Stop {
  from: number
  to: number
  /** Its middle, from 0 to 1. */
  at: number
}

export interface Ridge {
  key: string
  label: string
  /** From 0 to 1 at even places along the axis, and `NaN` in a gap. */
  heights: Float32Array
  /** One for each stop. Of single values, the share that lies there. */
  reads: readonly (number | null)[]
  /** Where it is highest. `null` without any number. */
  peak: number | null
  median: number | null
  count: number | null
}

export interface RidgeModel {
  rows: readonly Ridge[]
  stops: readonly Stop[]
  low: number
  high: number
  /** The rows are single values, so what is read is a share. */
  shares: boolean
  empty: boolean
  hidden: number
}

export type RidgePlotRows = readonly RidgePlotCurve[] | readonly RidgePlotValues[]
export type Range = readonly [from: number, to: number]

/** Rows that are drawn at most. */
export const MOST = 100
/** Numbers in a drawn curve. */
export const GRID = 257
/** About so many stretches are read along the axis. */
const STOPS = 24
/** Places at which the density is worked out, also a little beyond the axis. */
const FINE = 512
/** A value is no longer felt after so many widths of the bell around it. */
const REACH = 4

interface Read {
  low: number
  high: number
  stops: readonly Stop[]
  rows: readonly Omit<Ridge, 'key' | 'label'>[]
}

const isRange = (range: Range | undefined): range is Range =>
  range !== undefined && numberOf(range[0]) !== null && range[1] > range[0]

const missing = (count: number): Read['rows'][number] => ({
  heights: new Float32Array(GRID).fill(Number.NaN),
  reads: Array.from({ length: count }, () => null),
  peak: null,
  median: null,
  count: null,
})

function readCurves(rows: readonly RidgePlotCurve[], range: Range | undefined): Read {
  const curves = rows.map(({ curve }) => Array.from(curve ?? [], numberOf))
  const count = curves.reduce((most, curve) => Math.max(most, curve.length), 0)
  const [low, high] = isRange(range) ? range : [0, Math.max(1, count - 1)]
  const share = (i: number) => (count > 1 ? i / (count - 1) : 0.5)
  const stops = Array.from({ length: count }, (_, i): Stop => {
    const at = low + (high - low) * share(i)
    return { from: at, to: at, at: share(i) }
  })
  return {
    low,
    high,
    stops,
    rows: curves.map((curve) => {
      const best = curve.reduce<number>((so, value, i) => {
        const most = curve[so] ?? null
        return value !== null && (most === null || value > most) ? i : so
      }, 0)
      if ((curve[best] ?? null) === null) return missing(count)
      return {
        ...missing(0),
        reads: stops.map((_, i) => curve[i] ?? null),
        peak: stops[best]?.from ?? null,
        heights: count > GRID ? largestOf(curve, count) : bent(curve, share),
      }
    }),
  }
}

/** The largest of the numbers that share a place, so that none is lost. */
function largestOf(curve: readonly (number | null)[], count: number): Float32Array {
  const heights = new Float32Array(GRID).fill(Number.NaN)
  curve.forEach((value, i) => {
    const at = Math.round((i / (count - 1)) * (GRID - 1))
    const known = heights[at] ?? Number.NaN
    if (value !== null && !(known >= value)) heights[at] = value
  })
  return heights
}

/** Through all numbers, without passing any of them. */
function bent(curve: readonly (number | null)[], share: (i: number) => number): Float32Array {
  // The bend has a point every 3 units.
  const wide = (GRID - 1) * 3
  const heights = new Float32Array(GRID).fill(Number.NaN)
  for (const run of runs(
    curve.map((y, i): Point | null => (y === null ? null : [share(i) * wide, y])),
  )) {
    const path = smooth(run)
    const xs = path.map(([x]) => x)
    for (let i = 0; i < GRID; i++) {
      const y = pointAt(xs, path, i * 3)?.[1]
      if (y !== undefined) heights[i] = y
    }
    // One number alone is still a mark, wide enough for a dot.
    const [only] = path
    if (only && path.length === 1) {
      const at = Math.round(only[0] / 3)
      heights.fill(only[1], Math.max(0, at - 1), at + 2)
    }
  }
  return heights
}

const sortedOf = (values: readonly unknown[]) =>
  Float64Array.from(
    values.flatMap((value) => {
      const number = numberOf(value)
      return number === null ? [] : [number]
    }),
  ).sort()

/** Silverman's rule: narrower with more values, and values far out do not make it wide. */
export function widthOf(sorted: Float64Array): number {
  const count = sorted.length
  if (count < 2) return 0
  const mean = sorted.reduce((sum, value) => sum + value / count, 0)
  const spread = Math.sqrt(
    sorted.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (count - 1),
  )
  const middle = (percentile(sorted, 75) - percentile(sorted, 25)) / 1.34
  return 0.9 * (middle > 0 ? Math.min(spread, middle) : spread) * count ** -0.2
}

function readValues(
  rows: readonly RidgePlotValues[],
  range: Range | undefined,
  wanted: number | undefined,
): Read {
  const groups = rows.map(({ values }) => sortedOf(values ?? []))
  const known = groups.filter((group) => group.length > 0)
  if (known.length === 0) return { low: 0, high: 1, stops: [], rows: rows.map(() => missing(0)) }
  const least = known.reduce((so, group) => Math.min(so, group[0] ?? so), Number.POSITIVE_INFINITY)
  const most = known.reduce(
    (so, group) => Math.max(so, group.at(-1) ?? so),
    Number.NEGATIVE_INFINITY,
  )
  // The same for all rows, or they could not be compared.
  const widths = known.map(widthOf).filter((width) => width > 0 && Number.isFinite(width))
  const usual = widths.reduce((sum, width) => sum + width / widths.length, 0)
  const width =
    wanted !== undefined && wanted > 0 && Number.isFinite(wanted)
      ? wanted
      : usual || (most - least) / 40 || Math.abs(least) / 40 || 1

  const axis = valueAxis(least - 2 * width, most + 2 * width, STOPS)
  const [low, high] = isRange(range) ? range : [axis.min, axis.max]
  const edges = isRange(range)
    ? [...new Set([low, ...numberTicks(low, high, STOPS), high])]
    : axis.ticks
  const stops = edges.slice(1).map((to, i): Stop => {
    const from = edges[i] ?? to
    return { from, to, at: ((from + to) / 2 - low) / (high - low) }
  })

  const start = low - REACH * width
  const step = (high - low + 2 * REACH * width) / FINE
  // Narrower than the places at which it is worked out, it would be missed.
  const bell = Math.max(width, step)
  const reach = Math.ceil((REACH * bell) / step)
  const parts = Float64Array.from({ length: 2 * reach + 1 }, (_, i) =>
    Math.exp((((i - reach) * step) / bell) ** 2 / -2),
  )
  const whole = parts.reduce((sum, part) => sum + part, 0)
  /** Between the two closest of the places. */
  const between = (list: Float64Array, value: number) => {
    const at = Math.min(FINE, Math.max(0, (value - start) / step))
    const before = Math.floor(at)
    const from = list[before] ?? 0
    return from + ((list[before + 1] ?? from) - from) * (at - before)
  }

  return {
    low,
    high,
    stops,
    rows: groups.map((group) => {
      const count = group.length
      if (count === 0) return missing(stops.length)
      // Every value is given to the two places beside it first, or 100,000 of them would take long.
      const near = new Float64Array(FINE + 1)
      for (const value of group) {
        const at = (value - start) / step
        const before = Math.floor(at)
        if (before < 0 || before >= FINE) continue
        near[before] = (near[before] ?? 0) + 1 - (at - before)
        near[before + 1] = (near[before + 1] ?? 0) + at - before
      }
      const dense = new Float64Array(FINE + 1)
      near.forEach((amount, i) => {
        if (amount === 0) return
        const last = Math.min(FINE, i + reach)
        for (let k = Math.max(0, i - reach); k <= last; k++)
          dense[k] = (dense[k] ?? 0) + (amount / count) * ((parts[k - i + reach] ?? 0) / whole)
      })
      const upTo = new Float64Array(FINE + 1)
      for (let i = 1; i <= FINE; i++)
        upTo[i] = (upTo[i - 1] ?? 0) + ((dense[i - 1] ?? 0) + (dense[i] ?? 0)) / 2
      const heights = Float32Array.from({ length: GRID }, (_, i) =>
        between(dense, low + ((high - low) * i) / (GRID - 1)),
      )
      const best = heights.reduce((so, height, i) => (height > (heights[so] ?? 0) ? i : so), 0)
      return {
        heights,
        reads: stops.map(({ from, to }) => between(upTo, to) - between(upTo, from)),
        // Nothing is seen of values that are all outside of the range.
        peak: (heights[best] ?? 0) > 0 ? low + ((high - low) * best) / (GRID - 1) : null,
        median: percentile(group, 50),
        count,
      }
    }),
  }
}

export function readRidges(
  all: RidgePlotRows,
  range: Range | undefined,
  width: number | undefined,
): RidgeModel {
  const drawn = all.slice(0, MOST)
  const values = drawn.filter((row): row is RidgePlotValues => 'values' in row)
  const shares = values.length > 0
  const read = shares
    ? readValues(
        drawn.map((row) => ('values' in row ? row : { ...row, values: [] })),
        range,
        width,
      )
    : readCurves(drawn as readonly RidgePlotCurve[], range)
  let low = 0
  let high = 0
  for (const { heights } of read.rows)
    for (const height of heights) {
      if (height < low) low = height
      if (height > high) high = height
    }
  const keys = uniqueKeys(drawn.map(({ label }) => String(label)))
  return {
    ...read,
    shares,
    rows: read.rows.map((row, i) => ({
      ...row,
      key: keys[i] ?? String(i),
      label: String(drawn[i]?.label),
      // One scale for all rows, so that a higher one is more.
      heights: row.heights.map((height) =>
        high > low ? (height - low) / (high - low) : height * 0,
      ),
    })),
    empty: read.rows.every(({ peak, count }) => peak === null && !count),
    hidden: all.length - drawn.length,
  }
}

/** Where the rows stand in a picture of this height, in pixels. */
export interface Room {
  height: number
  /** From one row to the next. */
  apart: number
  /** The most that a curve rises. */
  rise: number
}

export function roomFor(count: number, overlap: number, height: number): Room {
  const reach = Math.min(10, Math.max(0.5, Number.isFinite(overlap) ? overlap : 1))
  const apart = height / Math.max(0.5, count - 1 + reach)
  return { height, apart, rise: count > 1 ? apart * reach : height }
}

/** The foot of a row. The last one stands at the bottom. */
export const footOf = (row: number, count: number, { height, apart }: Room) =>
  height - (count - 1 - row) * apart

/** Height of a curve between two of its numbers, from 0 to 1, and `NaN` in a gap. */
export function heightAt(heights: Float32Array, at: number): number {
  const place = Math.min(1, Math.max(0, at)) * (heights.length - 1)
  const before = Math.floor(place)
  const from = heights[before] ?? Number.NaN
  const to = heights[before + 1] ?? from
  const share = place - before
  // At the edge of a gap, the closer one.
  if (share === 0 || Number.isNaN(from) || Number.isNaN(to)) return share < 0.5 ? from : to
  return from + (to - from) * share
}

/** The row that is seen at a place: the first from the front that reaches as high. */
export function rowAt(rows: readonly Ridge[], room: Room, at: number, y: number): number {
  const front = rows.findLastIndex(({ heights }, i) => {
    const height = heightAt(heights, at)
    return footOf(i, rows.length, room) - (height || 0) * room.rise <= y + 2
  })
  return Math.max(0, front)
}
