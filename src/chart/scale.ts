/** A place on the x axis. Text is a category: places are evenly spaced, in the order given. */
export type ChartX = number | Date | string

export interface Tick {
  key: string
  /** Share of the axis, from 0 to 1. */
  at: number
  value: ChartX
  label: string
}

const stepFor = (span: number, count: number) => {
  const rough = span / Math.max(1, count)
  const power = 10 ** Math.floor(Math.log10(rough))
  const share = rough / power
  return power * (share <= 1 ? 1 : share <= 2 ? 2 : share <= 5 ? 5 : 10)
}

/** Whole multiples of 1, 2 or 5 times a power of ten, inside the range. */
export function numberTicks(min: number, max: number, count: number): number[] {
  if (!(max > min)) return [min]
  const step = stepFor(max - min, count)
  const first = Math.ceil(min / step - 1e-9)
  const last = Math.floor(max / step + 1e-9)
  // Rounded, because three steps of 0.1 are 0.30000000000000004.
  const places = Math.min(100, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) =>
    Number(((first + i) * step).toFixed(places)),
  )
}

/** The y axis: the range widened to whole ticks, so the first and last value have room. */
export function valueAxis(min: number, max: number, count: number) {
  let [low, high] = [min, max]
  if (low === high) {
    const room = Math.abs(low) / 2 || 1
    if (low !== 0) low -= room
    high += room
  }
  const step = stepFor(high - low, count)
  low = Math.floor(low / step + 1e-9) * step
  high = Math.ceil(high / step - 1e-9) * step
  return { min: low, max: high, ticks: numberTicks(low, high, (high - low) / step) }
}

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Index in a local date's parts: year, month, day, hour, minute, second. */
type Unit = 0 | 1 | 2 | 3 | 4 | 5
const DATE_STEPS: readonly (readonly [unit: Unit, amount: number, ms: number])[] = [
  [5, 1, SECOND],
  [5, 5, 5 * SECOND],
  [5, 15, 15 * SECOND],
  [5, 30, 30 * SECOND],
  [4, 1, MINUTE],
  [4, 5, 5 * MINUTE],
  [4, 15, 15 * MINUTE],
  [4, 30, 30 * MINUTE],
  [3, 1, HOUR],
  [3, 3, 3 * HOUR],
  [3, 6, 6 * HOUR],
  [3, 12, 12 * HOUR],
  [2, 1, DAY],
  [2, 2, 2 * DAY],
  [2, 7, 7 * DAY],
  [2, 14, 14 * DAY],
  [1, 1, 30 * DAY],
  [1, 3, 91 * DAY],
  [1, 6, 182 * DAY],
  [0, 1, 365 * DAY],
]

const FORMATS: Record<Unit, Intl.DateTimeFormatOptions> = {
  0: { year: 'numeric' },
  1: { month: 'short' },
  2: { day: 'numeric', month: 'short' },
  3: { timeStyle: 'short' },
  4: { timeStyle: 'short' },
  5: { timeStyle: 'medium' },
}

const isMidnight = (d: Date) => d.getHours() + d.getMinutes() + d.getSeconds() === 0

/** Starts of local hours, days, months or years inside the range, never more than `count`. */
export function dateTicks(min: number, max: number, count: number): { at: Date; unit: Unit }[] {
  if (!(max > min)) return [{ at: new Date(min), unit: isMidnight(new Date(min)) ? 2 : 3 }]
  const span = max - min
  const [unit, amount] = DATE_STEPS.find(([, , ms]) => span / ms <= count) ?? [
    0,
    Math.max(1, stepFor(span / (365 * DAY), count)),
  ]
  const d = new Date(min)
  const parts: [number, number, number, number, number, number] = [
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
  ]
  for (let i = unit + 1; i < 6; i++) parts[i] = i === 2 ? 1 : 0
  // Weeks start on Monday. Days are counted from the first one, because months differ in length.
  if (unit === 2) parts[2] -= amount >= 7 ? (d.getDay() + 6) % 7 : 0
  else parts[unit] -= parts[unit] % amount

  const ticks: { at: Date; unit: Unit }[] = []
  let last = Number.NEGATIVE_INFINITY
  for (;;) {
    const at = new Date(...parts)
    if (at.getTime() > max) return ticks
    // An hour that a clock change skips comes back as the next one, so it would appear twice.
    if (at.getTime() >= min && at.getTime() > last) {
      last = at.getTime()
      ticks.push({ at, unit })
    }
    parts[unit] += amount
  }
}

/** A tick that starts a larger unit says so: midnight shows the day, January shows the year. */
export function dateLabel(at: Date, unit: Unit, locale?: string): string {
  const shown = unit >= 3 && isMidnight(at) ? 2 : unit === 1 && at.getMonth() === 0 ? 0 : unit
  return new Intl.DateTimeFormat(locale, FORMATS[shown]).format(at)
}

/** The whole date, with the time only when some value has one. */
export function dateFormat(
  values: readonly number[],
  locale: string | undefined,
): (value: Date) => string {
  const days = values.every((value) => isMidnight(new Date(value)))
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(days ? {} : { timeStyle: 'short' }),
  })
  return (value) => format.format(value)
}

/** Decimals enough to tell two ticks apart. */
export function decimals(ticks: readonly number[]): number {
  const step = Math.abs((ticks[1] ?? 1) - (ticks[0] ?? 0)) || 1
  return Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
}

/** Moves places down, then up, until each is `gap` from the next. Order is kept. */
export function spread(wanted: readonly number[], gap: number, max: number): number[] {
  const order = wanted.map((_, i) => i).sort((a, b) => (wanted[a] ?? 0) - (wanted[b] ?? 0))
  const placed = [...wanted]
  let edge = 0
  for (const i of order) {
    placed[i] = Math.max(edge, wanted[i] ?? 0)
    edge = (placed[i] ?? 0) + gap
  }
  edge = max
  for (const i of order.reverse()) {
    placed[i] = Math.min(edge, placed[i] ?? 0)
    edge = (placed[i] ?? 0) - gap
  }
  return placed
}
