import type { DayLimits } from '../calendar/days'
import { type DayRange, dayOf, isBroken, isoOf, rangeOf } from '../calendar/range'
import { toLocalDay } from '../date-picker/dates'

export interface DateShortcut {
  label: string
  /** A day, or days counted from today: `-6` is six days ago. */
  from: number | Date
  /** The same for the last day. Today if left out. */
  to?: number | Date | undefined
}

const today = (offset: number) => {
  const now = toLocalDay(new Date())
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
}
const resolve = (day: number | Date) => (typeof day === 'number' ? today(day) : day)

/**
 * The days a shortcut stands for, from `min` to `max`. Nothing if there are none, or if one of them
 * cannot be chosen.
 */
export function daysOf(
  { from, to = 0 }: DateShortcut,
  { min, max, disabledDates }: DayLimits,
): DayRange | null {
  const range = rangeOf([resolve(from), resolve(to)])
  if (!range) return null
  const first = dayOf(min)
  const last = dayOf(max)
  const start = first && range[0] < first ? first : range[0]
  const end = last && range[1] > last ? last : range[1]
  return start <= end && !isBroken([start, end], disabledDates) ? [start, end] : null
}

export const isSame = (a: DayRange | null, b: DayRange | null) =>
  Boolean(a && b) && isoOf(a?.[0]) === isoOf(b?.[0]) && isoOf(a?.[1]) === isoOf(b?.[1])
