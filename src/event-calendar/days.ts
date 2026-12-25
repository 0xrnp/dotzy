import type { ReactNode } from 'react'
import type { Tone } from '../engine/wire'
import { namesOf } from '../sortable-list/arrange'

export interface CalendarEvent {
  id: string
  title: string
  start: Date
  /** When it ends. For whole days: the last day, which belongs to it. */
  end?: Date | undefined
  /**
   * Whole days. The time of `start` and `end` is ignored. The days are those of the visitor: write
   * `new Date(2026, 11, 25)`, because `new Date('2026-12-25')` is the 24th in America.
   */
  allDay?: boolean | undefined
  /** More about it, shown when it is pressed. */
  description?: ReactNode
  /** A name from the theme or any CSS colour. It groups events, so say it in the title as well. */
  color?: Tone | undefined
}

const DAY = 86_400_000
export const HOUR = 60
export const WHOLE_DAY = 24 * HOUR
/** A shorter event is drawn as long as this, or its title would not fit. In minutes. */
const SHORTEST = 30

/** Days since 1970, by the calendar on the wall. A day with a clock change counts like any other. */
export const dayNumber = (date: Date) =>
  Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY)

/** Local midnight of a day. */
export function dayAt(number: number): Date {
  const date = new Date(number * DAY)
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export const minuteOf = (date: Date) => date.getHours() * HOUR + date.getMinutes()

const isDate = (date: Date | undefined): date is Date =>
  date instanceof Date && !Number.isNaN(date.getTime())

export interface Span<E> {
  /** Its id, or another name if that is taken. */
  key: string
  event: E
  start: Date
  end: Date
  /** Its first and its last day. */
  from: number
  to: number
  /** Lies over days, and not at a time of one of them. */
  whole: boolean
}

/**
 * An evening that goes on after midnight is one evening, on the day it begins. When that day is
 * before `first`, the first one that is shown, it is on that one.
 */
const lastOf = ({ from, to, whole }: Span<unknown>, first: number) =>
  whole ? to : from < first && first <= to ? first : from

export const isOn = (span: Span<unknown>, day: number, first: number) =>
  span.from <= day && day <= lastOf(span, first)

/** Events with a start that is a date, in the order in which they are read. */
export function readSpans<E extends CalendarEvent>(events: readonly E[]): Span<E>[] {
  const keys = namesOf(events, ({ id }) => id)
  return events
    .flatMap((event, i): Span<E>[] => {
      const { start, allDay = false } = event
      if (!isDate(start)) return []
      const end = isDate(event.end) && event.end > start ? event.end : start
      // What ends at midnight takes nothing of the next day.
      const last = !allDay && end > start && minuteOf(end) === 0 ? 1 : 0
      const whole = allDay || end.getTime() - start.getTime() >= DAY
      const from = dayNumber(start)
      return [{ key: keys[i] ?? '', event, start, end, from, to: dayNumber(end) - last, whole }]
    })
    .sort(
      (a, b) =>
        a.from - b.from ||
        Number(b.whole) - Number(a.whole) ||
        b.to - a.to ||
        a.start.getTime() - b.start.getTime() ||
        String(a.event.title).localeCompare(String(b.event.title)),
    )
}

/** The part of an event that lies in one row of days. Days count from the first of the row. */
export interface Piece<E> {
  span: Span<E>
  from: number
  to: number
  lane: number
  /** It began before this row, or goes on after it. */
  before: boolean
  after: boolean
}

/**
 * Puts the events of one row under each other, so that none covers another. `opening` is the first
 * day of all rows.
 */
export function lanes<E>(
  spans: readonly Span<E>[],
  first: number,
  days: number,
  opening = first,
): Piece<E>[] {
  /** The last day that is taken in each lane. */
  const taken: number[] = []
  return spans.flatMap((span): Piece<E>[] => {
    const last = lastOf(span, opening)
    if (last < first || span.from >= first + days) return []
    const from = Math.max(0, span.from - first)
    const to = Math.min(days - 1, last - first)
    const free = taken.findIndex((day) => day < from)
    const lane = free < 0 ? taken.length : free
    taken[lane] = to
    return [{ span, from, to, lane, before: span.from < first, after: last >= first + days }]
  })
}

const covers = <E>({ from, to }: Piece<E>, day: number) => from <= day && day <= to

/** Leaves out what does not fit, and counts it for each day. The last lane is for that number. */
export function trim<E>(pieces: readonly Piece<E>[], most: number, days: number) {
  const each = Array.from({ length: days }, (_, day) => day)
  const crowded = each.map((day) => pieces.some((one) => one.lane >= most && covers(one, day)))
  const fits = (one: Piece<E>) =>
    one.lane < most - 1 ||
    (one.lane < most && !each.some((day) => crowded[day] === true && covers(one, day)))
  return {
    shown: pieces.filter(fits),
    more: each.map((day) => pieces.filter((one) => !fits(one) && covers(one, day)).length),
  }
}

/** The part of an event that lies in one day, in minutes from midnight. */
export interface Block<E> {
  span: Span<E>
  top: number
  bottom: number
  /** Its place among those at the same time, from 0 to 1. */
  left: number
  width: number
}

/** Puts events at the same time beside each other. */
export function blocks<E>(spans: readonly Span<E>[], day: number): Block<E>[] {
  const parts = spans
    .filter(({ whole, from, to }) => !whole && from <= day && day <= to)
    .map((span) => {
      const begins = span.from === day ? minuteOf(span.start) : 0
      const ends = dayNumber(span.end) === day ? minuteOf(span.end) : WHOLE_DAY
      const top = Math.min(begins, WHOLE_DAY - SHORTEST)
      return { span, top, bottom: Math.max(ends, top + SHORTEST), column: 0 }
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom)

  const done: Block<E>[] = []
  /** Events that hang together, because each is at the same time as another. */
  let group: typeof parts = []
  let ends: number[] = []
  const close = () => {
    for (const { span, top, bottom, column } of group) {
      // It takes the room beside it, as long as nothing else is there at that time.
      const next = group
        .filter((one) => one.column > column && one.top < bottom && one.bottom > top)
        .reduce((least, one) => Math.min(least, one.column), ends.length)
      done.push({
        span,
        top,
        bottom,
        left: column / ends.length,
        width: (next - column) / ends.length,
      })
    }
    group = []
    ends = []
  }
  for (const part of parts) {
    if (ends.every((end) => end <= part.top)) close()
    const free = ends.findIndex((end) => end <= part.top)
    part.column = free < 0 ? ends.length : free
    ends[part.column] = part.bottom
    group.push(part)
  }
  close()
  return done
}

export type CalendarView = 'month' | 'week'

/** The first day that is shown, and how many. A month is shown in whole weeks. */
export function period(view: CalendarView, date: Date, weekStartsOn: number) {
  const startOfWeek = (day: number) => day - ((dayAt(day).getDay() - weekStartsOn + 7) % 7)
  if (view === 'week') return { first: startOfWeek(dayNumber(date)), days: 7 }
  const first = startOfWeek(dayNumber(new Date(date.getFullYear(), date.getMonth(), 1)))
  const last = dayNumber(new Date(date.getFullYear(), date.getMonth() + 1, 0))
  return { first, days: Math.ceil((last - first + 1) / 7) * 7 }
}

/** The same day in the next or previous month, or its last day when that one is shorter. */
export function turn(view: CalendarView, date: Date, by: 1 | -1): Date {
  if (view === 'week') return dayAt(dayNumber(date) + 7 * by)
  const last = new Date(date.getFullYear(), date.getMonth() + by + 1, 0).getDate()
  return new Date(date.getFullYear(), date.getMonth() + by, Math.min(date.getDate(), last))
}
