import type { Signal } from '../engine/signal'

/** `live` is a good day, `strained` one that worked, but not well, and `down` one without service. */
export type UptimeDaySignal = Extract<Signal, 'live' | 'strained' | 'down'>

export interface UptimeDay {
  /** A day, such as `2026-11-02`. The later one counts when a day is there twice. */
  date: string
  /** How much of the day it worked, from 0 to 1. Anything else is no data. */
  share?: number | null | undefined
  /** How the day was, when nobody measured a share. With one, it says how the day looks. */
  signal?: UptimeDaySignal | undefined
  /** What happened, such as "API slow for 40 minutes". */
  note?: string | undefined
}

/** `none` is a day without data, which is neither good nor bad. */
export type Level = 'good' | 'some' | 'much' | 'none'

export interface Cell {
  /** Days since 1970, so that a day is the same one wherever it stands. */
  day: number
  level: Level
  share: number | null
  note: string | undefined
}

export interface Limits {
  goodFrom: number
  badBelow: number
}

const DAY = 86_400_000
/** Marks closer than this, in pixels, cannot be told apart or pointed at. */
const CLOSEST = 7
/** Numbers of days that people know how to read. */
const NEAT = [365, 180, 120, 90, 60, 30, 14, 7]
const LONGEST = 1000

/** Days are counted in UTC, where every one has 24 hours. Write them with `timeZone: 'UTC'`. */
export const toDate = (day: number) => new Date(day * DAY)

/** `null` for what is no day, such as the 30th of February. */
export function dayOf(date: string | undefined): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(date ?? '')) return null
  const time = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) return null
  return Math.round(time / DAY)
}

export const periodOf = (days: number) =>
  Number.isFinite(days) ? Math.min(LONGEST, Math.max(1, Math.floor(days))) : 90

export function newestDay(lists: readonly (readonly UptimeDay[])[]): number | null {
  let newest: number | null = null
  for (const list of lists)
    for (const { date } of list) {
      const day = dayOf(date)
      if (day !== null && (newest === null || day > newest)) newest = day
    }
  return newest
}

const shareOf = (share: unknown) =>
  typeof share === 'number' && share >= 0 && share <= 1 ? share : null
/** What a day without a share counts as in the mean. One that worked badly still worked. */
const COUNTS: Readonly<Record<UptimeDaySignal, number>> = { live: 1, strained: 1, down: 0 }
const LOOKS: Readonly<Record<UptimeDaySignal, Level>> = {
  live: 'good',
  strained: 'some',
  down: 'much',
}

const levelOf = (share: number, { goodFrom, badBelow }: Limits): Level =>
  share >= goodFrom ? 'good' : share < badBelow ? 'much' : 'some'

/** Every day up to `end`, also those without data, and the mean of those that have some. */
export function readDays(
  list: readonly UptimeDay[],
  end: number,
  period: number,
  limits: Limits,
): { cells: Cell[]; mean: number | null; counted: number } {
  const first = end - period + 1
  const cells = Array.from(
    { length: period },
    (_, i): Cell => ({ day: first + i, level: 'none', share: null, note: undefined }),
  )
  const counts = new Map<number, number>()
  for (const { date, share: given, signal, note } of list) {
    const day = dayOf(date)
    if (day === null || day < first || day > end) continue
    const share = shareOf(given)
    const known = signal !== undefined && Object.hasOwn(COUNTS, signal) ? signal : undefined
    const level = known ? LOOKS[known] : share === null ? 'none' : levelOf(share, limits)
    cells[day - first] = { day, level, share, note: note || undefined }
    const count = share ?? (known ? COUNTS[known] : null)
    if (count === null) counts.delete(day)
    else counts.set(day, count)
  }
  let sum = 0
  for (const count of counts.values()) sum += count
  return { cells, mean: counts.size > 0 ? sum / counts.size : null, counted: counts.size }
}

/** How many days have room, in a number that people know. All of them until the width is known. */
export function daysFor(period: number, width: number): number {
  if (width <= 0 || period * CLOSEST <= width) return period
  const room = Math.max(1, Math.floor(width / CLOSEST))
  return NEAT.find((days) => days <= room) ?? room
}

/** Writes a share with two decimals. It is cut and not rounded, so only everything is 100%. */
export function shareWriter(locale: string | undefined): (share: number) => string {
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })
  return (share) => {
    if (share <= 0 || share >= 1) return percent.format(share)
    if (share < 0.0001) return `< ${percent.format(0.0001)}`
    // 0.5799 * 10000 is a little less than 5799.
    return percent.format(Math.min(9999, Math.floor(share * 10_000 + 1e-6)) / 10_000)
  }
}
