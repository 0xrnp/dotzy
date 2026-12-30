import { toIsoDay, toLocalDay } from '../date-picker/dates'
import { timeOf } from '../time-field/times'

/** What is filled in. A moment needs both. */
export interface Parts {
  /** Midnight in local time. */
  day: Date | null
  /** "HH:MM" */
  time: string | null
}

const minutesIn = (date: Date) => date.getHours() * 60 + date.getMinutes()

export const partsOf = (moment: Date): Parts => ({
  day: toLocalDay(moment),
  time: timeOf(minutesIn(moment)),
})

/**
 * In autumn some times come twice, and `Date` gives the first. This is the second of them, when only
 * that one is not before `min`.
 */
function second(moment: Date, min: Date | undefined): Date {
  if (!isDate(min) || moment >= min) return moment
  // Almost everywhere the clocks go back by an hour, and on Lord Howe Island by half of one.
  const later = [30, 60].map((minutes) => new Date(moment.getTime() + minutes * 60_000))
  return later.find((one) => one >= min && minutesIn(one) === minutesIn(moment)) ?? moment
}

/**
 * Nothing while a part is missing, and for a time that the day does not have, because the clocks
 * go forward over it. `Date` would give another time instead of the one that was typed.
 */
export function momentOf({ day, time }: Parts, min?: Date): Date | null {
  if (!day || !time) return null
  const [hour = 0, minute = 0] = time.split(':').map(Number)
  const moment = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute)
  return minutesIn(moment) === hour * 60 + minute && moment.getDate() === day.getDate()
    ? second(moment, min)
    : null
}

/** YYYY-MM-DDTHH:MM, as `<input type="datetime-local">` sends it. */
export const toIsoMinute = (moment: Date) => `${toIsoDay(moment)}T${timeOf(minutesIn(moment))}`

export const isSameDay = (a: Date | null | undefined, b: Date | null | undefined) =>
  Boolean(a && b && toIsoDay(a) === toIsoDay(b))

const DAY = 24 * 60
/** Steps are counted from midnight, so every day has the same times. */
const atMinute = (date: Date, minute: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, Math.min(minute, DAY))

const isDate = (date: Date | undefined): date is Date =>
  date !== undefined && Number.isFinite(date.getTime())

/** The first time that can be chosen and is not before `min`, which may be in the middle of a minute. */
export function firstFrom(min: Date | undefined, step: number): Date | undefined {
  if (!isDate(min)) return undefined
  const minute = minutesIn(min) + (min.getSeconds() + min.getMilliseconds() > 0 ? 1 : 0)
  return second(atMinute(min, Math.ceil(minute / step) * step), min)
}

/** The last time that can be chosen and is not after `max`. */
export const lastUpTo = (max: Date | undefined, step: number): Date | undefined =>
  isDate(max) ? atMinute(max, Math.floor(minutesIn(max) / step) * step) : undefined
