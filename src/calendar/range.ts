import { useState } from 'react'
import { toIsoDay, toLocalDay } from '../date-picker/dates'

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

/**
 * Choosing takes two presses. Between them the first day is held here, with the day pointed at, and
 * the page still has the range it had.
 */
export function useRangePick(chosen: DayRange | null, choose: (range: DayRange) => void) {
  const [first, setFirst] = useState<Date | null>(null)
  const [at, setAt] = useState<Date | null>(null)
  return {
    pending: first !== null,
    shown: first ? inOrder(first, at ?? first) : chosen,
    pointed: first && at && isoOf(at) !== isoOf(first) ? at : null,
    pick: (day: Date) => {
      setFirst(first ? null : day)
      setAt(null)
      if (first) choose(inOrder(first, day))
    },
    point: (day: Date) => {
      if (first) setAt(day)
    },
    cancel: () => setFirst(null),
  }
}
