import { weekStart } from '../date-picker/dates'
import { knownLocale } from '../look/known-locale'
import type { Weekday } from '../recurrence-field/rule'

/**
 * Open from one time to another, both as "HH:MM" in 24 hours. The end is not in it: until 17:00 is
 * closed at 17:00. An end that is not later than the start is on the next day, so 22:00 to 02:00 goes
 * over midnight and belongs to the day on which it starts, 18:00 to 00:00 ends at midnight, and
 * 00:00 to 00:00 is a whole day. "24:00" is read as "00:00".
 */
export interface WeekSpan {
  from: string
  to: string
}

/** Plain JSON, by the names that `RecurrenceField` has too. A day with an empty list, or without one, is closed. */
export type WeekHoursValue = Readonly<Partial<Record<Weekday, readonly WeekSpan[]>>>

export const DAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
export const DAY = 1440
const WEEK = 7 * DAY

/** The time as "HH:MM", or null for anything else, because hours come from files and databases. */
export function readTime(time: unknown): string | null {
  if (time === '24:00') return '00:00'
  return typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
export function timeAt(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`
}

/** What is given for a day, also when it makes no sense. */
export function givenOn(hours: WeekHoursValue | null | undefined, day: Weekday) {
  const given = hours?.[day]
  return Array.isArray(given) ? (given as readonly Partial<WeekSpan>[]) : []
}

/** The spans of a day that can be read, from the earliest on. */
export const spansOn = (hours: WeekHoursValue | null | undefined, day: Weekday): WeekSpan[] =>
  givenOn(hours, day)
    .flatMap((span) => {
      const from = readTime(span?.from)
      const to = readTime(span?.to)
      return from === null || to === null ? [] : [{ from, to }]
    })
    .sort((a, b) => minutesOf(a.from) - minutesOf(b.from))

export const isOvernight = ({ from, to }: WeekSpan) => minutesOf(to) <= minutesOf(from)
export const isWholeDay = ({ from, to }: WeekSpan) => from === '00:00' && to === '00:00'

/** Start and end in minutes since the week began. The end can be in the next one. */
function placeOf(day: Weekday, span: WeekSpan): [start: number, end: number] {
  const start = DAYS.indexOf(day) * DAY + minutesOf(span.from)
  const end = DAYS.indexOf(day) * DAY + minutesOf(span.to)
  return [start, isOvernight(span) ? end + DAY : end]
}

/** Whether both are open at some time, also from Sunday night to Monday. */
export function overlap(a: { day: Weekday } & WeekSpan, b: { day: Weekday } & WeekSpan): boolean {
  const [start, end] = placeOf(a.day, a)
  const [from, to] = placeOf(b.day, b)
  return [-WEEK, 0, WEEK].some((shift) => start < to + shift && from + shift < end)
}

/** The day of the week and the minutes since midnight, where the clocks show it. */
export function clockAt(date: Date, timeZone?: string): { day: Weekday; minutes: number } | null {
  if (!Number.isFinite(date.getTime())) return null
  if (timeZone === undefined)
    return {
      day: DAYS[(date.getDay() + 6) % 7] ?? 'MO',
      minutes: date.getHours() * 60 + date.getMinutes(),
    }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return {
    day: DAYS.find((day) => day === read('weekday').slice(0, 2).toUpperCase()) ?? 'MO',
    minutes: Number(read('hour')) * 60 + Number(read('minute')),
  }
}

/**
 * Whether it is open at that moment. `timeZone` is where the shop is, such as `Asia/Kolkata`. Without
 * it, it is where the code runs, which on a server is rarely the same. An unknown zone throws a
 * `RangeError`.
 */
export function isOpenAt(
  hours: WeekHoursValue | null | undefined,
  date: Date,
  timeZone?: string,
): boolean {
  const now = clockAt(date, timeZone)
  if (!now) return false
  const at = DAYS.indexOf(now.day) * DAY + now.minutes
  return DAYS.some((day) =>
    spansOn(hours, day).some((span) => {
      const [start, end] = placeOf(day, span)
      return [at, at + WEEK].some((time) => start <= time && time < end)
    }),
  )
}

export interface WeekHoursWords {
  /** Between two times or two days. */
  to: (from: string, to: string) => string
  /** For a span of 24 hours that does not start at midnight. */
  nextDay: (from: string, to: string) => string
  allDay: string
  closed: string
}

export const WORDS: WeekHoursWords = {
  to: (from, to) => `${from} to ${to}`,
  nextDay: (from, to) => `${from} to ${to} the next day`,
  allDay: 'all day',
  closed: 'closed',
}

/** Days and times in a language, all from `Intl`. */
export function namesIn(wanted: string | undefined, words: WeekHoursWords) {
  const locale = knownLocale(wanted)
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  })
  const name = (weekday: 'long' | 'short') => {
    const written = new Intl.DateTimeFormat(locale, { weekday, timeZone: 'UTC' })
    return (day: Weekday) => {
      // 5 January 1970 was a Monday.
      const date = Date.UTC(1970, 0, 5 + DAYS.indexOf(day))
      const part = written.formatToParts(date).find(({ type }) => type === 'weekday')
      return part?.value ?? written.format(date)
    }
  }
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  // Sunday is 0 there, and the last one here.
  const first = (weekStart(time.resolvedOptions().locale) + 6) % 7
  const timeOf = (text: string) => time.format(minutesOf(text) * 60_000)
  const span = (one: WeekSpan) => {
    if (isWholeDay(one)) return words.allDay
    return (one.from === one.to ? words.nextDay : words.to)(timeOf(one.from), timeOf(one.to))
  }
  return {
    long: name('long'),
    short: name('short'),
    time: timeOf,
    span,
    list: (texts: readonly string[]) => list.format(texts),
    /** In the order in which the visitor's week goes. */
    week: [...DAYS.slice(first), ...DAYS.slice(0, first)],
  }
}

export interface WriteHoursOptions {
  /** Language of days and times, and the day on which the week begins. */
  locale?: string | undefined
  /** The words between them, for another language than English. */
  words?: Partial<WeekHoursWords> | undefined
}

/** The hours as one line, such as "Mon to Fri 9:00 to 17:00, Sat and Sun closed". */
export function writeHours(
  hours: WeekHoursValue | null | undefined,
  { locale, words }: WriteHoursOptions = {},
): string {
  const said = { ...WORDS, ...words }
  const names = namesIn(locale, said)
  const groups: { days: Weekday[]; text: string }[] = []
  for (const day of names.week) {
    const spans = spansOn(hours, day)
    const text = spans.length > 0 ? names.list(spans.map(names.span)) : said.closed
    const last = groups.at(-1)
    if (last?.text === text) last.days.push(day)
    else groups.push({ days: [day], text })
  }
  return groups
    .map(({ days, text }) => {
      const [first = 'MO', last = first] = [days[0], days.at(-1)]
      const written =
        days.length > 2
          ? said.to(names.short(first), names.short(last))
          : names.list(days.map(names.short))
      return `${written} ${text}`
    })
    .join(', ')
}
