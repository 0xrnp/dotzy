/*
 * Days are calendar days, counted as whole numbers from 1 January 1970. Nothing in here knows of a
 * time zone, so that no change of the clocks can move one. Only what `nextDates` takes and gives
 * back is a `Date`, at local midnight as in `DatePicker`.
 */

/** The names that calendars use, from RFC 5545. */
export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU'

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year'

/** A day of the month, where -1 is the last, or a weekday in it, such as the second Tuesday. */
export type RecurrenceDay =
  | { day: number }
  | {
      /** -1 is the last. */
      nth: 1 | 2 | 3 | 4 | -1
      weekday: Weekday
    }

/** On its last day it still happens. */
export type RecurrenceEnd = { until: string } | { times: number }

/** Plain JSON. Days are written as YYYY-MM-DD. */
export interface Recurrence {
  /** The first day it can happen. Weeks, months and years are counted from the one it is in. */
  start: string
  /** With `week`, 2 is every second week. */
  every: number
  unit: RecurrenceUnit
  /** For `week`. That of `start` when left out. */
  weekdays?: readonly Weekday[] | undefined
  /** The day a week begins on, which matters for every second week. Monday when left out. */
  weekStart?: Weekday | undefined
  /** For `year`, from 1 to 12. That of `start` when left out. */
  month?: number | undefined
  /** For `month` and `year`. The day of the month of `start` when left out. */
  on?: RecurrenceDay | undefined
  /** Without it, it never ends. */
  end?: RecurrenceEnd | undefined
}

/** As `Date` counts them. */
export const WEEKDAYS: readonly Weekday[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

const DAY = 86_400_000
const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month, day) / DAY
/** Calendars write a year with four digits. */
const LAST = dayNumber(9999, 11, 31)

const weekdayOf = (day: number) => (((day + 4) % 7) + 7) % 7
const monthOf = (day: number) => {
  const date = new Date(day * DAY)
  return date.getUTCFullYear() * 12 + date.getUTCMonth()
}

export function readDay(text: unknown): number | undefined {
  const [, year, month, date] =
    /^([1-9]\d{3})-(\d\d)-(\d\d)$/.exec(typeof text === 'string' ? text : '') ?? []
  const day = dayNumber(Number(year), Number(month) - 1, Number(date))
  // There is no 30 February, and `Date` would give one in March.
  return Number.isFinite(day) && isoOf(day) === text ? day : undefined
}
const isoOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

const whole = (n: unknown, from: number, to: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= from && n <= to

/** What a value means: everything that was left out is filled in, and what is wrong is left out. */
export interface Rule {
  start: number
  every: number
  unit: RecurrenceUnit
  /** In the order of the week. */
  weekdays: readonly Weekday[]
  weekStart: Weekday
  /** From 1 to 12. */
  month: number
  on: RecurrenceDay
  until?: number
  times?: number
}

export function readRule(value: Recurrence | null | undefined): Rule | null {
  const start = readDay(value?.start)
  if (!value || start === undefined) return null
  const { every, unit, weekdays, weekStart = 'MO', month } = value
  const on = typeof value.on === 'object' ? value.on : undefined
  const end = typeof value.end === 'object' ? value.end : undefined
  if (!['day', 'week', 'month', 'year'].includes(unit)) return null
  const first = WEEKDAYS.includes(weekStart) ? weekStart : 'MO'
  const after = (day: Weekday) => (WEEKDAYS.indexOf(day) - WEEKDAYS.indexOf(first) + 7) % 7
  const date = new Date(start * DAY)
  const own = WEEKDAYS[weekdayOf(start)] ?? 'MO'
  const until = end && 'until' in end ? readDay(end.until) : undefined
  const times = end && 'times' in end && whole(end.times, 1, Infinity) ? end.times : undefined
  const known =
    on &&
    ('day' in on
      ? whole(on.day, 1, 31) || on.day === -1
      : [1, 2, 3, 4, -1].includes(on.nth) && WEEKDAYS.includes(on.weekday))
  return {
    start,
    every: whole(every, 1, Number.MAX_SAFE_INTEGER) ? every : 1,
    unit,
    weekdays: Array.isArray(weekdays)
      ? WEEKDAYS.filter((day) => weekdays.includes(day)).sort((a, b) => after(a) - after(b))
      : [own],
    weekStart: first,
    month: month !== undefined && whole(month, 1, 12) ? month : date.getUTCMonth() + 1,
    on: known ? on : { day: date.getUTCDate() },
    ...(until === undefined ? null : { until }),
    ...(times === undefined ? null : { times }),
  }
}

/** The day in a month, counted from the year 0, or none if the month is too short for it. */
function dayIn(month: number, on: RecurrenceDay): number | undefined {
  const first = dayNumber(Math.floor(month / 12), month % 12, 1)
  const length = dayNumber(Math.floor(month / 12), (month % 12) + 1, 1) - first
  if ('day' in on) {
    const date = on.day < 0 ? length : on.day
    return date > length ? undefined : first + date - 1
  }
  const wanted = WEEKDAYS.indexOf(on.weekday)
  if (on.nth > 0) return first + ((wanted - weekdayOf(first) + 7) % 7) + 7 * (on.nth - 1)
  const last = first + length - 1
  return last - ((weekdayOf(last) - wanted + 7) % 7)
}

/** The days, weeks, months or years of a rule one after another, each with its days in order. */
function periodsOf({ start, every, unit, weekdays, weekStart, month, on }: Rule) {
  const { length, first, begin, days } = {
    day: {
      length: 1,
      first: start,
      begin: (at: number) => at,
      days: (at: number) => [at],
    },
    week: {
      length: 7,
      first: start - ((weekdayOf(start) - WEEKDAYS.indexOf(weekStart) + 7) % 7),
      begin: (at: number) => at,
      days: (at: number) =>
        weekdays.map((day) => at + ((WEEKDAYS.indexOf(day) - weekdayOf(at) + 7) % 7)),
    },
    month: {
      length: 1,
      first: monthOf(start),
      begin: (at: number) => dayNumber(Math.floor(at / 12), at % 12, 1),
      days: (at: number) => [dayIn(at, on)],
    },
    year: {
      length: 12,
      first: Math.floor(monthOf(start) / 12) * 12,
      begin: (at: number) => dayNumber(Math.floor(at / 12), 0, 1),
      days: (at: number) => [dayIn(at + month - 1, on)],
    },
  }[unit]
  const step = length * every
  return {
    begin: (n: number) => begin(first + n * step),
    days: (n: number) => days(first + n * step),
    /** The last period that begins on a day or before it. */
    at: (day: number) => {
      const place = unit === 'month' || unit === 'year' ? monthOf(day) : day
      return Math.max(0, Math.floor((place - first) / step))
    },
  }
}

/** The days of a rule from one day on, at most `count` of them. */
export function daysOf(rule: Rule, from: number, count: number): number[] {
  const { begin, days, at } = periodsOf(rule)
  const last = Math.min(rule.until ?? LAST, LAST)
  const found: number[] = []
  let times = 0
  // Only what ends after so many times has to be counted from its start.
  for (let n = rule.times === undefined ? at(from) : 0; found.length < count; n++) {
    // Also ends one that never happens, such as each 30 February, and a step too large to count.
    if (!(begin(n) <= last)) break
    for (const day of days(n)) {
      if (day === undefined || day < rule.start) continue
      times++
      if (day > last || times > (rule.times ?? Infinity)) return found
      if (day >= from && found.length < count) found.push(day)
    }
  }
  return found
}

/**
 * The next days on which it happens, from a day on and with it, at most `count` of them. The rule
 * keeps its own start, so this can be asked for any day later on. As in `DatePicker`, a day is
 * local midnight. A month without the 31st is left out, and so is a year without 29 February.
 */
export function nextDates(value: Recurrence | null | undefined, from: Date, count: number): Date[] {
  const rule = readRule(value)
  const day = dayNumber(from.getFullYear(), from.getMonth(), from.getDate())
  if (!rule || Number.isNaN(day)) return []
  return daysOf(rule, day, count).map(toLocalDate)
}

export function toLocalDate(day: number): Date {
  const date = new Date(day * DAY)
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/**
 * What stands after `RRULE:` in a calendar file, from RFC 5545. Empty for a rule that means nothing.
 *
 * The start is no part of it. Give the first of `nextDates(value, start)` as `DTSTART`, counted
 * from the day it starts and not from today: calendars count that day as the first time, whether the
 * rule fits it or not. The end is written as a day, as for
 * an event without a time. For one with a time, calendars want `UNTIL` as a moment in UTC.
 */
export function toRRule(value: Recurrence | null | undefined): string {
  const rule = readRule(value)
  if (!rule || (rule.unit === 'week' && rule.weekdays.length === 0)) return ''
  const { every, unit, weekdays, weekStart, month, on, until, times } = rule
  const inMonth = 'day' in on ? `BYMONTHDAY=${on.day}` : `BYDAY=${on.nth}${on.weekday}`
  return [
    `FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[unit]}`,
    every > 1 && `INTERVAL=${every}`,
    unit === 'week' && every > 1 && weekStart !== 'MO' && `WKST=${weekStart}`,
    unit === 'week' && `BYDAY=${weekdays.join(',')}`,
    unit === 'year' && `BYMONTH=${month}`,
    (unit === 'month' || unit === 'year') && inMonth,
    until !== undefined && `UNTIL=${isoOf(until).replaceAll('-', '')}`,
    times !== undefined && `COUNT=${times}`,
  ]
    .filter(Boolean)
    .join(';')
}
