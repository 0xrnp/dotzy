import { useState } from 'react'
import { toIsoDay, toLocalDay } from '../date-picker/dates'
import type { DayLimits } from './days'

/** Two days in local time, the earlier first. They can be the same. */
export type DayRange = readonly [from: Date, to: Date]

/** A date that can be shown, or nothing. */
export const dayOf = (date: Date | null | undefined): Date | null =>
  date && Number.isFinite(date.getTime()) ? toLocalDay(date) : null

const inOrder = (a: Date, b: Date): DayRange => (a <= b ? [a, b] : [b, a])

export function rangeOf(range: DayRange | null | undefined): DayRange | null {
  const from = dayOf(range?.[0])
  const to = dayOf(range?.[1])
  return from && to ? inOrder(from, to) : null
}

/** What a form gets, and what tells one choice from another. */
export const isoOf = (date: Date | null | undefined) => (date ? toIsoDay(date) : '')

/** Whether a day in it cannot be chosen. */
export function isBroken([from, to]: DayRange, off: DayLimits['disabledDates']): boolean {
  if (!off) return false
  if (typeof off !== 'function') {
    return off.some((date) => {
      const day = dayOf(date)
      return day !== null && from <= day && day <= to
    })
  }
  for (let day = from; day <= to; ) {
    if (off(day)) return true
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  }
  return false
}

/**
 * Choosing takes two presses. Between them the first day is held here, with the day pointed at, and
 * the page still has the range it had.
 */
export function useRangePick(
  chosen: DayRange | null,
  choose: (range: DayRange) => void,
  off: DayLimits['disabledDates'],
) {
  const [first, setFirst] = useState<Date | null>(null)
  const [pointed, setPointed] = useState<Date | null>(null)
  /** From the first day to this one, if nothing is in the way. */
  const upTo = (day: Date) => {
    const range = first && inOrder(first, day)
    return range && !isBroken(range, off) ? range : null
  }
  const at = pointed && upTo(pointed) ? pointed : null
  return {
    pending: first !== null,
    shown: first ? inOrder(first, at ?? first) : chosen,
    pointed: first && at && isoOf(at) !== isoOf(first) ? at : null,
    pick: (day: Date) => {
      const range = upTo(day)
      setFirst(range ? null : day)
      setPointed(null)
      if (range) choose(range)
    },
    point: (day: Date) => {
      if (first) setPointed(day)
    },
    cancel: () => setFirst(null),
  }
}
