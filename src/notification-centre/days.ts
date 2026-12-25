import type { ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import { dayAt, dayNumber } from '../event-calendar/days'

export interface CentreNotification {
  id: string
  title: ReactNode
  description?: ReactNode
  /** When it came: a `Date`, milliseconds, or a text with a time, such as `2026-12-25T09:30:00Z`. */
  date: Date | number | string
  /** Left out, the component keeps it, and starts with unread. */
  read?: boolean | undefined
  /** `failed` and `strained` give it their colour, and a word before its title. */
  signal?: Signal | undefined
  /** Where it leads. */
  href?: string | undefined
  /** Matches the `value` of one of the `filters`. */
  kind?: string | undefined
  /** What can be done right here. If one returns a promise, its button works until that settles. */
  actions?: readonly { label: ReactNode; onPress: () => unknown }[] | undefined
}

export interface Dated {
  item: CentreNotification
  /** Milliseconds, or `undefined` for a date that is none. */
  time: number | undefined
}
export interface Day {
  /** Days since 1970 by the calendar on the wall, or `null` for those without a date. */
  day: number | null
  items: Dated[]
}

/** The last time there is, less the two days that a time zone and a day by itself may need. */
const LAST = 8.64e15 - 2 * 864e5

const timeOf = (date: unknown): number | undefined => {
  if (!(date instanceof Date) && typeof date !== 'number' && typeof date !== 'string')
    return undefined
  const time = new Date(date).getTime()
  return Math.abs(time) <= LAST ? time : undefined
}

export const dated = (items: readonly CentreNotification[]): Dated[] =>
  items
    .map((item) => ({ item, time: timeOf(item.date) }))
    .sort((a, b) =>
      a.time === undefined || b.time === undefined
        ? Number(a.time === undefined) - Number(b.time === undefined)
        : b.time - a.time,
    )

/** The newest first, day by day, in the time zone of the visitor. */
export function byDay(items: readonly Dated[]): Day[] {
  const days: Day[] = []
  for (const one of items) {
    const day = one.time === undefined ? null : dayNumber(new Date(one.time))
    const last = days.at(-1)
    if (last && last.day === day) last.items.push(one)
    else days.push({ day, items: [one] })
  }
  return days
}

/** "Today" and "Yesterday" in any language, and then the date. */
export function dayWriter(locale: string | undefined, today: number) {
  const near = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const same = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
  const other = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  return (day: number) => {
    const away = day - today
    if (away === 0 || away === -1) return near.format(away, 'day')
    const date = dayAt(day)
    return (date.getFullYear() === dayAt(today).getFullYear() ? same : other).format(date)
  }
}
