import {
  type ChartX,
  dateLabel,
  dateTicks,
  numberTicks,
  type Tick,
  valueAxis,
} from '../chart/scale'

export interface ScatterPoint {
  /** Its place in the data. Two points with the same `key` are the same point before and after. */
  key: string
  x: number | Date
  y: number
  size: number | null
  group: number
  name: string | null
  /** Shares of the plot, with y down. */
  at: readonly [number, number]
  /** From 1 to 5: how many dots lie between the middle of its mark and the edge. */
  reach: number
}

export interface Fields {
  x: string
  y: string
  size: string | undefined
  group: string | undefined
  name: string | undefined
}

export interface ScatterModel {
  /** From left to right, which is the order of the arrow keys. */
  points: readonly ScatterPoint[]
  groups: readonly string[]
  x: { min: number; max: number; dates: boolean }
  y: { min: number; max: number; ticks: readonly number[] }
  sizes: { least: number; most: number } | null
}

const LARGEST = 5
const TICKS_Y = 4

const finite = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null
const place = (value: unknown) =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value : finite(value)

const range = (values: readonly number[]) => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const value of values) {
    if (value < min) min = value
    if (value > max) max = value
  }
  return [min, max] as const
}

/**
 * The area of a mark follows its value, so twice as much looks twice as large. Less than nothing is
 * drawn as nothing.
 */
export const reachOf = (size: number, most: number) =>
  most > 0
    ? Math.min(
        LARGEST,
        Math.max(1, Math.round((Math.sqrt(Math.max(0, size) / most) * (2 * LARGEST + 1) - 1) / 2)),
      )
    : 1

/** A row without a number for both axes has no place, and is left out. */
export function readPoints(
  data: readonly object[],
  fields: Fields,
  order: readonly string[],
): ScatterModel {
  const read = (row: object, key: string | undefined): unknown =>
    key === undefined ? undefined : Reflect.get(row, key)
  const groups = [...new Set(order)]
  const seen = new Map<string, number>()
  const rows = data.flatMap((row, i) => {
    const x = place(read(row, fields.x))
    const y = finite(read(row, fields.y))
    if (x === null || y === null) return []
    const groupName = fields.group === undefined ? '' : String(read(row, fields.group) ?? '')
    if (!groups.includes(groupName)) groups.push(groupName)
    const named = read(row, fields.name)
    const name = named === undefined || named === null ? null : String(named)
    const times = name === null ? 0 : (seen.get(name) ?? 0)
    if (name !== null) seen.set(name, times + 1)
    return [
      {
        key: name === null ? String(i) : times === 0 ? name : `${name} ${times}`,
        x,
        y,
        size: finite(read(row, fields.size)),
        group: groups.indexOf(groupName),
        name,
      },
    ]
  })
  const dates = rows.length > 0 && rows.every(({ x }) => x instanceof Date)
  const [left, right] = range(rows.map(({ x }) => Number(x)))
  const [low, high] = range(rows.map(({ y }) => y))
  const none = rows.length === 0
  const room = (right - left) * 0.02 || 1
  const x = none
    ? { min: 0, max: 1 }
    : dates
      ? { min: left - room, max: right + room }
      : valueAxis(left, right, 8)
  const y = none ? { min: 0, max: 1, ticks: [] } : valueAxis(low, high, TICKS_Y)
  const sized = rows.flatMap(({ size }) => (size === null ? [] : [size]))
  const [least, most] = range(sized)
  return {
    points: rows
      .map(
        (row): ScatterPoint => ({
          ...row,
          at: [(Number(row.x) - x.min) / (x.max - x.min), (y.max - row.y) / (y.max - y.min)],
          reach: row.size === null ? 1 : reachOf(row.size, most),
        }),
      )
      .sort((a, b) => Number(a.x) - Number(b.x) || a.y - b.y),
    groups,
    x: { min: x.min, max: x.max, dates },
    y,
    sizes: sized.length > 0 ? { least, most } : null,
  }
}

/** Width of a character in the axis, in pixels. */
const CHARACTER = 7.9
const BETWEEN = 24

/** As many labels under the plot as fit without touching. */
export function ticksX(
  { min, max, dates }: ScatterModel['x'],
  width: number,
  locale: string | undefined,
  format: (value: ChartX) => string,
  own: boolean,
): Tick[] {
  if (width <= 0) return []
  for (let count = Math.max(1, Math.floor(width / 60)); ; count--) {
    const ticks: Tick[] = dates
      ? dateTicks(min, max, count).map(({ at, unit }) => ({
          key: String(at.getTime()),
          at: (at.getTime() - min) / (max - min),
          value: at,
          label: own ? format(at) : dateLabel(at, unit, locale),
        }))
      : numberTicks(min, max, count).map((value) => ({
          key: String(value),
          at: (value - min) / (max - min),
          value,
          label: format(value),
        }))
    const widest = Math.max(...ticks.map(({ label }) => label.length)) * CHARACTER + BETWEEN
    const gap = ((ticks[1]?.at ?? 1) - (ticks[0]?.at ?? 0)) * width
    if (count <= 1 || gap >= widest) return ticks
  }
}

/** The point closest to a place in pixels, if one is near enough. */
export function closest(
  points: readonly ScatterPoint[],
  [x, y]: readonly [number, number],
  [width, height]: readonly [number, number],
  near: number,
  only: number | null,
): number | null {
  let best: number | null = null
  let least = near * near
  points.forEach(({ at, group }, i) => {
    if (only !== null && group !== only) return
    const far = (at[0] * width - x) ** 2 + (at[1] * height - y) ** 2
    if (far <= least) {
      least = far
      best = i
    }
  })
  return best
}

/** The next point above (`-1`) or below (`1`), as straight as it can be. */
export function beyond(
  points: readonly ScatterPoint[],
  from: number,
  way: 1 | -1,
  only: number | null,
): number | null {
  const start = points[from]
  if (!start) return null
  let best: number | null = null
  let least = Number.POSITIVE_INFINITY
  points.forEach(({ at, group }, i) => {
    const down = (at[1] - start.at[1]) * way
    if (down <= 0 || (only !== null && group !== only)) return
    // Sideways counts three times, or the way up would wander off.
    const far = Math.hypot(down, (at[0] - start.at[0]) * 3)
    if (far < least) {
      least = far
      best = i
    }
  })
  return best
}

export interface GroupSummary {
  count: number
  x: readonly [number, number, number]
  y: readonly [number, number, number]
}

/** Lowest, middle and highest, for a table when there are too many points for one row each. */
export function summaryOf(points: readonly ScatterPoint[], group: number): GroupSummary | null {
  const own = points.filter((point) => point.group === group)
  if (own.length === 0) return null
  const three = (values: number[]) => {
    const sorted = values.sort((a, b) => a - b)
    const middle = sorted[(sorted.length - 1) >> 1] ?? 0
    return [sorted[0] ?? 0, middle, sorted.at(-1) ?? 0] as const
  }
  return {
    count: own.length,
    x: three(own.map(({ x }) => Number(x))),
    y: three(own.map(({ y }) => y)),
  }
}
