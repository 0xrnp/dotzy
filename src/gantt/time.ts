/**
 * A day as `2026-10-08`, the same day everywhere, or a moment as a `Date` or a text with a time,
 * shown in the time zone of the visitor.
 */
export type GanttTime = string | Date
export type GanttScale = 'day' | 'week' | 'month' | 'quarter'

const DAY = 86_400_000
const PLAIN = /^(\d{4})-(\d{2})-(\d{2})$/
/** Years that databases use for "never" would make the chart wider than a browser can draw. */
const FIRST = Date.UTC(1900, 0, 1) / DAY
const LAST = Date.UTC(2200, 0, 1) / DAY

/** `at` is in days since 1970 by the calendar on the wall. A day with a clock change is like any other. */
export interface Moment {
  at: number
  /** A day, and not a moment in it. */
  whole: boolean
}

/** `local` is false on a server, which has another time zone than its visitors. */
export function readTime(value: unknown, local: boolean): Moment | null {
  const plain = typeof value === 'string' ? PLAIN.exec(value) : null
  if (plain) {
    const at = Date.parse(`${value}T00:00:00Z`) / DAY
    // Some browsers read 31 February as a day in March.
    const real = Number.isFinite(at) && isoDay(at) === value
    return real && at >= FIRST && at <= LAST ? { at, whole: true } : null
  }
  if (typeof value !== 'string' && !(value instanceof Date)) return null
  const date = new Date(value)
  const at = local
    ? Date.UTC(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
      ) / DAY
    : date.getTime() / DAY
  return at >= FIRST && at <= LAST ? { at, whole: false } : null
}

export const isoDay = (at: number) => new Date(at * DAY).toISOString().slice(0, 10)

/** The same kind of value, some days later. The time of day stays, also over a clock change. */
export function shiftTime<T extends GanttTime | undefined>(value: T, days: number): T
export function shiftTime(value: GanttTime | undefined, days: number): GanttTime | undefined {
  if (value === undefined || days === 0) return value
  if (typeof value === 'string' && PLAIN.test(value)) {
    return isoDay(Date.parse(`${value}T00:00:00Z`) / DAY + days)
  }
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return typeof value === 'string' ? date.toISOString() : date
}

export const sameTime = (a: GanttTime | undefined, b: GanttTime | undefined) =>
  a === b || (a instanceof Date && b instanceof Date && a.getTime() === b.getTime())

/** Today, in days since 1970. */
export function dayNow(): number {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY
}

export const weekdayOf = (day: number) => (((Math.floor(day) + 4) % 7) + 7) % 7

type Unit = 'day' | 'week' | 'month' | 'quarter' | 'year'

export const SCALES: Readonly<
  Record<GanttScale, { width: number; fine: Unit; coarse: Unit; room: number }>
> = {
  /** `width` is that of a day in pixels, `room` are the days that stay free at both ends. */
  day: { width: 36, fine: 'day', coarse: 'month', room: 5 },
  week: { width: 14, fine: 'week', coarse: 'month', room: 10 },
  month: { width: 4, fine: 'month', coarse: 'year', room: 25 },
  quarter: { width: 1.5, fine: 'quarter', coarse: 'year', room: 60 },
}

/** The first day of the unit that `day` lies in, or of one `by` further. */
export function startOf(unit: Unit, day: number, weekStartsOn: number, by = 0): number {
  const whole = Math.floor(day)
  if (unit === 'day') return whole + by
  if (unit === 'week') return whole - ((weekdayOf(whole) - weekStartsOn + 7) % 7) + 7 * by
  const date = new Date(whole * DAY)
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()]
  if (unit === 'year') return Date.UTC(year + by, 0, 1) / DAY
  const months = unit === 'quarter' ? 3 : 1
  return Date.UTC(year, month - (month % months) + by * months, 1) / DAY
}

export interface Cell {
  from: number
  to: number
}

/** The units that have a part between two days. */
export function cellsOf(unit: Unit, first: number, last: number, weekStartsOn: number): Cell[] {
  const cells: Cell[] = []
  let from = startOf(unit, first, weekStartsOn)
  while (from < last) {
    const to = startOf(unit, from, weekStartsOn, 1)
    cells.push({ from, to })
    from = to
  }
  return cells
}

const dateOf = (at: number) => new Date(Math.round(at * DAY))

/** Dates in words. All of them are read as UTC, because `at` already is what the wall says. */
export function dateWriter(locale: string | undefined) {
  const format = (options: Intl.DateTimeFormatOptions) => {
    const made = new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: 'gregory',
      timeZone: 'UTC',
    })
    return Object.assign((at: number) => made.format(dateOf(at)), { made })
  }
  const day = format({ day: 'numeric', month: 'short', year: 'numeric' })
  const moment = format({
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  const units: Record<Exclude<Unit, 'week' | 'quarter'>, (at: number) => string> = {
    day: format({ day: 'numeric' }),
    month: format({ month: 'long', year: 'numeric' }),
    year: format({ year: 'numeric' }),
  }
  return {
    ...units,
    shortMonth: format({ month: 'short' }),
    moment: ({ at, whole }: Moment) => (whole ? day(at) : moment(at)),
    /** From its first to its last day. */
    span: (start: Moment, end: Moment | null) => {
      const last = end && end.at > start.at ? end : start
      const { made } = start.whole && last.whole ? day : moment
      return last === start
        ? (start.whole ? day : moment)(start.at)
        : made.formatRange(dateOf(start.at), dateOf(last.at))
    },
  }
}
export type DateWriter = ReturnType<typeof dateWriter>
