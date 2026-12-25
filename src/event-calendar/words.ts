import { intlFor } from '../date-picker/dates'
import { dayAt, type Span } from './days'

export interface EventCalendarLabels {
  previousMonth: string
  nextMonth: string
  previousWeek: string
  nextWeek: string
  today: string
  /** Names the choice between a month and a week. */
  view: string
  month: string
  week: string
  allDay: string
  /** Names the part of a week that scrolls. */
  hours: string
  /** The button for events that did not fit on a day. */
  more: (count: number) => string
  /** For a month or a week without events, where a list is shown. */
  nothing: string
}

export const labelsIn = (locale: string | undefined): EventCalendarLabels => ({
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  previousWeek: 'Previous week',
  nextWeek: 'Next week',
  today: 'Today',
  view: 'View',
  month: 'Month',
  week: 'Week',
  allDay: 'All day',
  hours: 'Hours',
  more: (count) => `${count.toLocaleString(locale)} more`,
  nothing: 'Nothing planned',
})

/** Dates and times as they are written in a language. Months and names of days as in DatePicker. */
export function writer(locale: string | undefined) {
  const intl = intlFor(locale)
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory' })
  // `9:00 AM`, but `09:00`. Left to itself a range is written in another way than one time.
  const twelve = format({ hour: 'numeric' }).resolvedOptions().hour12
  const clock = { hour: twelve ? 'numeric' : '2-digit', minute: '2-digit' } as const
  const time = format(clock)
  const days = format({ day: 'numeric', month: 'long', year: 'numeric' })
  const whole = format({ weekday: 'short', day: 'numeric', month: 'short' })
  const exact = format({
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...clock,
  })
  const range = (by: Intl.DateTimeFormat, from: Date, to: Date) =>
    from.getTime() === to.getTime() ? by.format(from) : by.formatRange(from, to)
  return {
    ...intl,
    time: (date: Date) => time.format(date),
    times: ({ start, end }: Span<unknown>) => range(time, start, end),
    week: (first: number) => days.formatRange(dayAt(first), dayAt(first + 6)),
    /** When an event is, with its days. */
    when: ({ event, start, end, from, to }: Span<{ allDay?: boolean | undefined }>) =>
      event.allDay ? range(whole, dayAt(from), dayAt(to)) : range(exact, start, end),
  }
}

export type Writer = ReturnType<typeof writer>
