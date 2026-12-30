import type { RecurrenceUnit } from './rule'

/** The parts of a rule, written in the visitor's language, to make a sentence of. */
export interface RecurrenceWords {
  unit: RecurrenceUnit
  /** To choose the words by. `number` is the same, written out. */
  every: number
  number: string
  /** For `week`, such as "Tuesday and Friday". */
  weekdays: string
  /**
   * For `month` and `year`. A `date` is "31" in a month, and "29 February" in a year. `nth` is -1
   * for the last such weekday, and `last` is the last day.
   */
  on: { date: string } | { nth: 1 | 2 | 3 | 4 | -1; weekday: string } | 'last'
  /** For `year`. */
  month: string
  /** Not every month or year has that day, and those without it are left out. */
  skips: boolean
  start: string
  end: { until: string } | { times: string; once: boolean } | null
}

export interface RecurrenceFieldLabels {
  /** Names the choice of how often. */
  repeats: string
  /** Stands there while nothing is chosen, and takes the choice back. */
  never: string
  units: Record<RecurrenceUnit, string>
  /** Names the number of days, weeks, months or years from one to the next. */
  apart: Record<RecurrenceUnit, string>
  weekdays: string
  month: string
  /** Names the choice between a day of the month and a weekday in it. */
  on: string
  day: string
  first: string
  second: string
  third: string
  fourth: string
  last: string
  lastDay: string
  dayOfMonth: string
  weekday: string
  starts: string
  ends: string
  endsNever: string
  endsOn: string
  endsAfter: string
  until: string
  times: string
  /** Says in one sentence what was chosen. */
  sentence: (rule: RecurrenceWords) => string
  /** Names the list of dates. */
  next: string
  over: string
  /** Said when no day of the week is chosen. */
  noWeekdays: string
  /** Said when the last day is before the first. */
  endsEarly: string
  /** Said when there is no such day, such as 30 February, or none before the end. */
  impossible: string
  pickDate: string
  previousMonth: string
  nextMonth: string
  today: string
  selected: string
  /** Gets the name of the number. */
  decrease: (name: string) => string
  increase: (name: string) => string
}

const NTH = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', [-1]: 'last' }

function sentence(rule: RecurrenceWords): string {
  const { unit, every, number, weekdays, on, month, skips, start, end } = rule
  const often = every === 1 ? unit : every === 2 ? `second ${unit}` : `${number} ${unit}s`
  const inMonth = () => {
    const of = unit === 'year' ? ` of ${month}` : ''
    if (on === 'last') return ` on the last day${of}`
    if ('nth' in on) return ` on the ${NTH[on.nth]} ${on.weekday}${of}`
    const day = unit === 'year' ? ` on ${on.date}` : ` on day ${on.date}`
    return skips ? `${day}, in ${unit}s that have it,` : day
  }
  const when = unit === 'week' ? ` on ${weekdays}` : unit === 'day' ? '' : inMonth()
  const until = !end
    ? ''
    : 'until' in end
      ? ` until ${end.until}`
      : `, ${end.once ? 'once' : `${end.times} times`}`
  return `Every ${often}${when} from ${start}${until}.`
}

export const ENGLISH: RecurrenceFieldLabels = {
  repeats: 'Repeats',
  never: 'Does not repeat',
  units: { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' },
  apart: { day: 'Days apart', week: 'Weeks apart', month: 'Months apart', year: 'Years apart' },
  weekdays: 'On these days',
  month: 'Month',
  on: 'On',
  day: 'A date',
  first: 'The first',
  second: 'The second',
  third: 'The third',
  fourth: 'The fourth',
  last: 'The last',
  lastDay: 'The last day',
  dayOfMonth: 'Day',
  weekday: 'Weekday',
  starts: 'Starts',
  ends: 'Ends',
  endsNever: 'Never',
  endsOn: 'On a day',
  endsAfter: 'After',
  until: 'Last day',
  times: 'Times',
  sentence,
  next: 'Next dates',
  over: 'It has ended.',
  noWeekdays: 'Choose at least one day of the week.',
  endsEarly: 'It ends before it starts.',
  impossible: 'There is no such day, so it never happens.',
  pickDate: 'Pick a date',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  today: 'Today',
  selected: 'selected',
  decrease: (name) => `${name}: decrease`,
  increase: (name) => `${name}: increase`,
}
