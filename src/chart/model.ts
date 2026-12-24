import type { Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import {
  type ChartX,
  dateFormat,
  dateLabel,
  dateTicks,
  decimals,
  numberTicks,
  type Tick,
  valueAxis,
} from './scale'
import type { Dots } from './shape'

export type ChartKind = 'line' | 'bar' | 'area'

export interface ChartSeries {
  /** The field of a row that holds the value. */
  key: string
  label: string
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface ChartThreshold {
  value: number
  label: string
  /** What passing it means. */
  signal?: 'strained' | 'failed' | undefined
}

export interface ChartModel {
  /** Along x, smallest first. */
  values: readonly ChartX[]
  xs: readonly number[]
  /** One for each value along x, unique, and the same after the data has moved. */
  keys: readonly string[]
  domain: readonly [number, number]
  /** Shares of the width, one for each value along x. */
  places: readonly number[]
  /** Width that belongs to one value along x, as a share. For bars. */
  band: number
  columns: readonly { series: ChartSeries; numbers: readonly (number | null)[]; points: Dots }[]
  y: { min: number; max: number; ticks: readonly number[] }
  /** From a value to a share of the height, down from the top. */
  toY: (value: number) => number
  formatX: (value: ChartX) => string
  formatNumber: (value: number) => string
  locale: string | undefined
  empty: boolean
}

const field = (row: object, key: string): unknown => Reflect.get(row, key)
const asNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

const TICKS_Y = 4

export function readChart(
  data: readonly object[],
  xKey: string,
  series: readonly ChartSeries[],
  thresholds: readonly ChartThreshold[],
  kind: ChartKind,
  locale?: string,
): ChartModel {
  const rows = data.flatMap((row): { row: object; value: ChartX; x: number }[] => {
    const value = field(row, xKey)
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? [] : [{ row, value, x: value.getTime() }]
    }
    if (typeof value === 'number') return Number.isFinite(value) ? [{ row, value, x: value }] : []
    return [{ row, value: String(value ?? ''), x: Number.NaN }]
  })
  if (rows.some(({ x }) => Number.isNaN(x))) {
    rows.forEach((entry, i) => {
      entry.x = i
      if (typeof entry.value !== 'string') entry.value = String(entry.value)
    })
  } else rows.sort((a, b) => a.x - b.x)

  const xs = rows.map(({ x }) => x)
  const values = rows.map(({ value }) => value)
  const seen = new Map<string, number>()
  const keys = values.map((value) => {
    const key = String(value.valueOf())
    const times = seen.get(key) ?? 0
    seen.set(key, times + 1)
    return times === 0 ? key : `${key} ${times}`
  })
  const first = xs[0] ?? 0
  const last = xs.at(-1) ?? 0
  // A bar needs room on both sides, and the closest two bars decide how much.
  const step = xs.reduce((least, x, i) => {
    const gap = x - (xs[i - 1] ?? Number.NEGATIVE_INFINITY)
    return gap > 0 ? Math.min(least, gap) : least
  }, Number.POSITIVE_INFINITY)
  const room = kind === 'bar' ? (Number.isFinite(step) ? step : 1) / 2 : 0
  const domain = [first - room, last + room] as const
  const span = domain[1] - domain[0]
  const toX = (x: number) => (span > 0 ? (x - domain[0]) / span : 0.5)

  const columns = series.map((one) => ({
    series: one,
    numbers: rows.map(({ row }) => asNumber(field(row, one.key))),
  }))
  let low = kind === 'line' ? Number.POSITIVE_INFINITY : 0
  let high = kind === 'line' ? Number.NEGATIVE_INFINITY : 0
  let empty = true
  for (const { numbers } of columns) {
    for (const n of numbers) {
      if (n === null) continue
      empty = false
      low = Math.min(low, n)
      high = Math.max(high, n)
    }
  }
  for (const { value } of thresholds) {
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  const y = low <= high ? valueAxis(low, high, TICKS_Y) : { min: 0, max: 1, ticks: [] }
  const toY = (value: number) => (y.max - value) / (y.max - y.min)

  // Two more places than the axis needs, because a value is read more closely than a tick.
  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimals(y.ticks) + 2,
  })
  const date = dateFormat(values.some((v) => v instanceof Date) ? xs : [], locale)

  return {
    values,
    xs,
    keys,
    domain,
    places: xs.map(toX),
    band: span > 0 ? (2 * room) / span : 0,
    columns: columns.map(({ series: one, numbers }) => ({
      series: one,
      numbers,
      points: numbers.map((n, i): Point | null => (n === null ? null : [toX(xs[i] ?? 0), toY(n)])),
    })),
    y,
    toY,
    formatX: (value) =>
      value instanceof Date
        ? date(value)
        : typeof value === 'number'
          ? value.toLocaleString(locale, { useGrouping: false })
          : value,
    formatNumber: (value) => number.format(value),
    locale,
    empty,
  }
}

/** Width of a character in the axis, in pixels. Generous, so that labels never touch. */
const CHARACTER = 7.9
const BETWEEN = 20

/** As many labels along x as fit without touching. */
export function xTicks(
  model: ChartModel,
  kind: ChartKind,
  width: number,
  format: ((value: ChartX) => string) | undefined,
): Tick[] {
  const { values, xs, keys, places, domain } = model
  if (values.length === 0 || width <= 0) return []
  const [min, max] = domain
  const place = (x: number) => (max > min ? (x - min) / (max - min) : 0.5)
  const dates = values[0] instanceof Date

  // Bars and categories are labelled themselves. A line has a ruler under it instead.
  if (kind === 'bar' || typeof values[0] === 'string' || values.length === 1) {
    const unit = dateTicks(xs[0] ?? 0, xs.at(-1) ?? 0, xs.length)[0]?.unit ?? 2
    const all = values.map((value, i) => ({
      key: keys[i] ?? '',
      at: places[i] ?? 0,
      value,
      label:
        format?.(value) ??
        (value instanceof Date ? dateLabel(value, unit, model.locale) : model.formatX(value)),
    }))
    const widest = Math.max(...all.map(({ label }) => label.length)) * CHARACTER + BETWEEN
    const closest = width / Math.max(1, values.length - (kind === 'bar' ? 0 : 1))
    const every = Math.max(1, Math.ceil(widest / closest))
    return all.filter((_, i) => i % every === 0)
  }

  for (let count = Math.max(1, Math.floor(width / 60)); ; count--) {
    const ticks: Tick[] = dates
      ? dateTicks(min, max, count).map(({ at, unit }) => ({
          key: String(at.getTime()),
          at: place(at.getTime()),
          value: at,
          label: format?.(at) ?? dateLabel(at, unit, model.locale),
        }))
      : numberTicks(min, max, count).map((value) => ({
          key: String(value),
          at: place(value),
          value,
          label: format?.(value) ?? model.formatX(value),
        }))
    const fits = ticks.every((tick, i) => {
      const next = ticks[i + 1]
      if (!next) return true
      const needs = ((tick.label.length + next.label.length) / 2) * CHARACTER + BETWEEN
      return (next.at - tick.at) * width >= needs
    })
    if (fits || count <= 1) return ticks
  }
}

/** The value along x closest to a share of the width. */
export function nearest(places: readonly number[], at: number): number {
  let low = 0
  let high = places.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if ((places[middle] ?? 0) < at) low = middle
    else high = middle
  }
  return at - (places[low] ?? 0) <= (places[high] ?? 0) - at ? low : high
}
