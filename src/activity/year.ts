import { weekStart } from '../date-picker/dates'

export interface ActivityDay {
  /** A day, such as `2026-11-02`. */
  date: string
  count: number
}

export interface ActivityTotals {
  count: number
  /** Days with anything on them. */
  active: number
  /** The most active days in a row. */
  longest: number
  busiest: ActivityDay | null
  from: Date
  to: Date
}

export interface Cell extends ActivityDay {
  /** 0 is nothing, 4 is among the most. */
  level: 0 | 1 | 2 | 3 | 4
}

export interface Month {
  key: string
  first: Date
  days: Cell[]
}

const DAY = 86_400_000

/**
 * Days are counted in UTC, where every one has 24 hours, so that no day is lost or doubled when
 * the clocks change. Write them with `timeZone: 'UTC'`.
 */
export const toDate = (date: string) => new Date(`${date}T00:00:00Z`)
const toNumber = (date: string) => {
  const time = toDate(date).getTime()
  return Number.isNaN(time) ? null : Math.round(time / DAY)
}
/** The last readable day in the data. */
export const lastDay = (data: readonly ActivityDay[]) =>
  data
    .map(({ date }) => date)
    .filter((date) => toNumber(date) !== null)
    .sort()
    .at(-1)
const toDay = (number: number) => new Date(number * DAY).toISOString().slice(0, 10)

/** Every day of the year that ends with `end`, in weeks and in months. */
export function readYear(data: readonly ActivityDay[], end: string, locale: string) {
  const to = toNumber(end) ?? 0
  const last = toDate(end)
  const from = Date.UTC(last.getUTCFullYear() - 1, last.getUTCMonth(), last.getUTCDate()) / DAY + 1

  const counts = new Map<number, number>()
  for (const { date, count } of data) {
    const day = toNumber(date)
    if (day === null || day < from || day > to || !(count > 0)) continue
    counts.set(day, (counts.get(day) ?? 0) + count)
  }
  // One wild day must not make all others look like nothing, so the top of the scale is the
  // count that only one active day in twenty is above.
  const sorted = [...counts.values()].sort((a, b) => a - b)
  const top = sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 1
  const levelOf = (count: number) =>
    count > top * 0.75 ? 4 : count > top * 0.5 ? 3 : count > top * 0.25 ? 2 : count > 0 ? 1 : 0

  const cells: Cell[] = []
  for (let day = from; day <= to; day++) {
    const count = counts.get(day) ?? 0
    cells.push({ date: toDay(day), count, level: levelOf(count) })
  }

  /** Empty places before the first day, so that a row is always the same day of the week. */
  const lead = (new Date(from * DAY).getUTCDay() - weekStart(locale) + 7) % 7
  const weeks = Math.ceil((lead + cells.length) / 7)

  const months = new Map<string, Month>()
  let run = 0
  let longest = 0
  let busiest: Cell | null = null
  for (const cell of cells) {
    const key = cell.date.slice(0, 7)
    const month = months.get(key) ?? { key, first: toDate(cell.date), days: [] }
    month.days.push(cell)
    months.set(key, month)
    run = cell.count > 0 ? run + 1 : 0
    longest = Math.max(longest, run)
    if (cell.count > (busiest?.count ?? 0)) busiest = cell
  }
  const totals: ActivityTotals = {
    count: sorted.reduce((sum, count) => sum + count, 0),
    active: sorted.length,
    longest,
    busiest,
    from: new Date(from * DAY),
    to: last,
  }
  return { cells, lead, weeks, months: [...months.values()], totals }
}

export type Year = ReturnType<typeof readYear>
