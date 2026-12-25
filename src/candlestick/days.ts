import { dateLabel, dateTicks, numberTicks, valueAxis } from '../chart/scale'
import { amountOf, field, numberOf } from '../plot/read'

export interface CandlestickDay {
  /** A date, its time in milliseconds, or text such as `2026-03-09`. */
  day: Date | number | string
  /** A day without `open` or `close` is one without trade. */
  open: number | null | undefined
  high?: number | null | undefined
  low?: number | null | undefined
  close: number | null | undefined
  volume?: number | null | undefined
}

/** A day with trade, or a few of them in one. */
export interface Candle {
  /** Where it begins and ends, in milliseconds. */
  from: number
  to: number
  open: number
  high: number
  low: number
  close: number
  volume: number | null
}

export interface Day extends Candle {
  /** Its place on an axis that has places for days without trade as well. */
  slot: number
}

/** The part of the axis and of the prices that is in the picture. */
export interface View {
  left: number
  right: number
  low: number
  high: number
  volume: number
}

export interface Placed extends Candle {
  /** Its middle on the axis, counted in days. */
  at: number
}

export interface Cut {
  candles: readonly Placed[]
  view: View
  ticks: readonly number[]
  /** How many days there are in a candle. */
  merged: number
  /** Days without trade have a place. */
  gaps: boolean
}

/** Pixels from one candle to the next, at least: three dots, and room. */
export const PITCH = 9
/** How many days a candle may hold, times powers of ten. */
const MERGES = [1, 2, 3, 5, 7]

function timeOf(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(new Date(value).getTime()) ? value : null
  if (value instanceof Date) return timeOf(value.getTime())
  if (typeof value !== 'string') return null
  // Text without a time is that day where the reader is. `Date` would take midnight in London.
  const time = new Date(/^\d{4}-\d\d-\d\d$/.test(value) ? `${value}T00:00` : value).getTime()
  return Number.isNaN(time) ? null : time
}

/** Puts the days in order. */
export function readDays(data: readonly unknown[]): Day[] {
  const known = new Map<number, Candle>()
  for (const row of data) {
    const time = timeOf(field(row, 'day'))
    const open = numberOf(field(row, 'open'))
    const close = numberOf(field(row, 'close'))
    if (time === null || open === null || close === null) continue
    known.set(time, {
      from: time,
      to: time,
      open,
      close,
      high: Math.max(numberOf(field(row, 'high')) ?? open, open, close),
      low: Math.min(numberOf(field(row, 'low')) ?? open, open, close),
      volume: amountOf(field(row, 'volume')),
    })
  }
  const all = [...known.values()].sort((a, b) => a.from - b.from)
  const steps = all.slice(1).map(({ from }, i) => from - (all[i]?.from ?? from))
  // The usual step, which is an hour for hours. One odd value cannot change it.
  const step = steps.toSorted((a, b) => a - b)[(steps.length - 1) >> 1] ?? 1
  let slot = 0
  return all.map((candle, i) => {
    // Step by step, because months and days with a clock change differ in length.
    if (i > 0) slot += Math.max(1, Math.round((steps[i - 1] ?? step) / step))
    return { ...candle, slot }
  })
}

/** Index of the first day at or after a time. */
export function dayAt(days: readonly Day[], time: number): number {
  let [low, high] = [0, days.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if ((days[middle]?.from ?? 0) < time) low = middle + 1
    else high = middle
  }
  return low
}

/** First and last day of a range of times. There is always one day in it. */
export function daysIn(days: readonly Day[], range: readonly [number, number]): [number, number] {
  const last = days.length - 1
  if (last < 0 || range.some(Number.isNaN)) return [0, Math.max(0, last)]
  const from = Math.min(last, dayAt(days, Math.min(...range)))
  const end = dayAt(days, Math.max(...range))
  const to = days[end]?.from === Math.max(...range) ? end : end - 1
  return [from, Math.max(from, Math.min(last, to))]
}

function mergeFor(slots: number, width: number): number {
  const least = Math.max(1, (slots * PITCH) / Math.max(PITCH, width))
  const power = 10 ** Math.floor(Math.log10(least))
  return (MERGES.find((share) => share * power >= least) ?? 10) * power
}

/** The prices with some room, and round numbers in between. */
function priceAxis(low: number, high: number) {
  if (low === high) return valueAxis(low, high, 4)
  const room = high * 0.04 - low * 0.04
  const [min, max] = [low - room, high + room]
  return { min, max, ticks: numberTicks(min, max, 5) }
}

/**
 * Days from one index to another, as candles that have room in this width. First the places of days
 * without trade go, and then a candle holds more than one day.
 */
export function cut(
  days: readonly Day[],
  from: number,
  to: number,
  width: number,
  wantsGaps: boolean,
): Cut {
  const [first, last] = [days[from], days[to]]
  if (!first || !last) {
    const view = { left: 0, right: 1, low: 0, high: 1, volume: 0 }
    return { candles: [], view, ticks: [], merged: 1, gaps: false }
  }
  const gaps = wantsGaps && (last.slot - first.slot + 1) * PITCH <= width
  const merged = gaps ? 1 : mergeFor(to - from + 1, width)
  // Counted from the first day of all, so that candles stay the same while the range moves.
  const groupOf = (i: number) => (gaps ? (days[i]?.slot ?? 0) : Math.floor(i / merged))
  const candles: Placed[] = []
  let [low, high, volume, group] = [first.low, first.high, 0, -1]
  for (let i = from; i <= to; i++) {
    const day = days[i]
    if (!day) continue
    low = Math.min(low, day.low)
    high = Math.max(high, day.high)
    const candle = candles.at(-1)
    if (candle && groupOf(i) === group) {
      candle.to = day.to
      candle.close = day.close
      candle.high = Math.max(candle.high, day.high)
      candle.low = Math.min(candle.low, day.low)
      if (day.volume !== null) candle.volume = (candle.volume ?? 0) + day.volume
    } else {
      group = groupOf(i)
      const { slot: _, ...rest } = day
      candles.push({ ...rest, at: (group + 0.5) * merged })
    }
  }
  for (const candle of candles) volume = Math.max(volume, candle.volume ?? 0)
  const { min, max, ticks } = priceAxis(low, high)
  return {
    candles,
    merged,
    gaps,
    ticks,
    view: {
      left: groupOf(from) * merged,
      right: (groupOf(to) + 1) * merged,
      low: min,
      high: max,
      volume,
    },
  }
}

const DAY = 24 * 60 * 60 * 1000

/** All of them begin at midnight. */
function isPlain(days: readonly Day[], from: number, to: number): boolean {
  for (let i = from; i <= to; i++) {
    const at = new Date(days[i]?.from ?? 0)
    if (at.getHours() + at.getMinutes() + at.getSeconds() > 0) return false
  }
  return true
}

/** Pixels of a character of a name on the axis. Generous, so that names never touch. */
const CHARACTER = 8

/** Names under the axis, each at a share of the width. None while the width is not known. */
export function dayTicks(
  days: readonly Day[],
  from: number,
  to: number,
  { view: { left, right }, gaps }: Cut,
  width: number,
  locale: string | undefined,
): { key: number; at: number; label: string }[] {
  const [first, last] = [days[from], days[to]]
  if (!first || !last || width === 0) return []
  // Without hours in the data there are none to name, however much room there is.
  const most = (last.from - first.from) / DAY
  const count = Math.max(3, width / 64)
  const plain = most < count && isPlain(days, from, to)
  let edge = Number.NEGATIVE_INFINITY
  return dateTicks(first.from, last.from, plain ? most : count).flatMap(({ at, unit }) => {
    const time = at.getTime()
    // A day without trade is named at the next one with it.
    const i = Math.min(to, dayAt(days, time))
    const day = days[i]
    if (!day) return []
    const share = ((gaps ? day.slot : i) + 0.5 - left) / (right - left)
    const label = dateLabel(unit === 2 ? new Date(day.from) : at, unit, locale)
    const half = (label.length * CHARACTER) / 2
    const middle = share * width
    if (middle - half < edge || middle + half > width + 10) return []
    edge = middle + half + 8
    return [{ key: time, at: share, label }]
  })
}
