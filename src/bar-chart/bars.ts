import type { ChartSeries, ChartThreshold } from '../chart/model'
import { type ChartModel, readChart } from '../chart/model'
import { valueAxis } from '../chart/scale'
import { numberOf, plainRows, uniqueKeys } from '../plot/read'

/**
 * - `grouped`: beside each other, to compare single values
 * - `stacked`: on top of each other, to compare sums
 * - `share`: every stack is 100%, to compare what it is made of
 */
export type BarChartKind = 'grouped' | 'stacked' | 'share'

export interface Bar {
  key: string
  /** Its place in the list of series. */
  series: number
  /** Where it lies along the axis of values, from 0 to 1. */
  from: number
  to: number
  below: boolean
  /** Where it lies across its row, from 0 to 1. */
  at: number
  thick: number
}

export interface BarRow {
  key: string
  /** One for each series. `null` is missing. */
  numbers: readonly (number | null)[]
  bars: readonly Bar[]
  /** `null` when every value is missing. */
  total: number | null
  /** All values without their signs, which is what a share is a share of. */
  size: number
  /** The end of what lies above zero, where the total is written. */
  end: number
}

export interface BarModel {
  rows: readonly BarRow[]
  /** The words along the bottom, or down the side. */
  names: ChartModel
  min: number
  max: number
  ticks: readonly number[]
  /** From a value to its place along the axis, from 0 to 1. */
  place: (value: number) => number
  empty: boolean
  /** How many rows are left out. */
  hidden: number
}

const TICKS = 4
/** Rows that are drawn at most. Tens of thousands stop the page. */
export const MOST = 200
/** Share of its row that the bars take. The style sheet has the rest at both sides. */
const WIDE = 0.76
/** A bar thinner than this cannot be seen, and one thinner than `ROOMY` has no room around it. */
const THIN = 2
const ROOMY = 5

/** How many rows have room in a width, with so many bars beside each other in each. */
export const rowsFor = (width: number, bars: number) =>
  Math.min(MOST, Math.max(1, Math.floor((width * WIDE) / (THIN * Math.max(1, bars)))))

export const isTight = (width: number, rows: number, bars: number) =>
  (width * WIDE) / Math.max(1, rows * bars) < ROOMY

/** The newest rows where there are times or numbers, and the first ones of a list of names. */
function lastRows(all: ChartModel, most: number): ChartModel & { hidden: number } {
  const hidden = Math.max(0, all.values.length - most)
  if (hidden === 0) return { ...all, hidden }
  const from = typeof all.values[0] === 'string' ? 0 : hidden
  const some = <T>(list: readonly T[]) => list.slice(from, from + most)
  return {
    ...all,
    hidden,
    values: some(all.values),
    xs: some(all.xs),
    keys: some(all.keys),
    places: some(all.places),
    columns: all.columns.map(({ series, numbers, points }) => ({
      series,
      numbers: some(numbers),
      points: some(points),
    })),
  }
}

export function readBars(
  data: readonly object[],
  x: string,
  series: readonly ChartSeries[],
  thresholds: readonly ChartThreshold[],
  kind: BarChartKind,
  locale: string | undefined,
  most = MOST,
): BarModel {
  const fields = [x, ...series.map(({ key }) => key)]
  const read = lastRows(readChart(plainRows(data, fields), x, series, [], 'bar', locale), most)
  const count = read.values.length
  // Every row has the same room. A day that is missing in the data is no empty place here.
  const names: ChartModel = {
    ...read,
    places: read.values.map((_, i) => (i + 0.5) / count),
    band: count > 0 ? 1 / count : 0,
  }

  let low = 0
  let high = 0
  const rows = read.values.map((_, i) => {
    const numbers = read.columns.map((column) => numberOf(column.numbers[i]))
    let above = 0
    let under = 0
    for (const n of numbers) {
      if (n !== null && n > 0) above += n
      if (n !== null && n < 0) under += n
    }
    const size = above - under
    const known = numbers.some((n) => n !== null)
    const spans = { above: 0, under: 0 }
    const drawn = numbers.flatMap((n, k): { series: number; from: number; to: number }[] => {
      if (n === null) return []
      if (kind === 'grouped') return [{ series: k, from: 0, to: n }]
      const part = kind === 'share' ? (size > 0 ? n / size : 0) : n
      const side = part < 0 ? 'under' : 'above'
      const from = spans[side]
      spans[side] += part
      return [{ series: k, from, to: spans[side] }]
    })
    for (const { to } of drawn) {
      low = Math.min(low, to)
      high = Math.max(high, to)
    }
    return { key: read.keys[i] ?? '', numbers, drawn, size, total: known ? above + under : null }
  })
  if (kind !== 'share') {
    for (const { value } of thresholds) {
      const limit = numberOf(value)
      if (limit === null) continue
      low = Math.min(low, limit)
      high = Math.max(high, limit)
    }
  } else if (low === 0) high = 1
  const axis = valueAxis(low, high, TICKS)
  const min = kind === 'share' ? Math.max(-1, axis.min) : axis.min
  const max = kind === 'share' ? Math.min(1, axis.max) : axis.max
  const place = (value: number) =>
    max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0

  const keys = uniqueKeys(series.map(({ key }) => key))
  const each = kind === 'grouped' ? 1 / Math.max(1, series.length) : 1
  return {
    names,
    min,
    max,
    ticks: axis.ticks,
    place,
    empty: rows.every(({ total }) => total === null),
    hidden: read.hidden,
    rows: rows.map(({ drawn, ...row }) => ({
      ...row,
      end: place(Math.max(0, ...drawn.map(({ to }) => to))),
      bars: drawn.map(({ series: k, from, to }) => ({
        key: keys[k] ?? String(k),
        series: k,
        from: place(Math.min(from, to)),
        to: place(Math.max(from, to)),
        below: to < from,
        at: kind === 'grouped' ? k * each : 0,
        thick: each,
      })),
    })),
  }
}
