const SECOND = 1000

const known = new Map<string | undefined, (milliseconds: number) => string>()

/**
 * Writes a length of time the short way, in the words of a language: "0.4ms", "312ms", "3.4s",
 * "42s", "2m 10s", "1h 5m", and nothing for what is not a number. Kept for each language, because making one is slow and lists are long.
 */
export function durationFormat(locale: string | undefined): (milliseconds: number) => string {
  const old = known.get(locale)
  if (old) return old
  const write = (unit: string, digits = 0) =>
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit,
      unitDisplay: 'narrow',
      maximumFractionDigits: digits,
    })
  const fine = write('millisecond', 2)
  const some = write('millisecond', 1)
  const whole = write('millisecond')
  const tenths = write('second', 1)
  const seconds = write('second')
  const minutes = write('minute')
  const hours = write('hour')

  const format = (milliseconds: number) => {
    if (!Number.isFinite(milliseconds)) return ''
    const ms = Math.max(0, milliseconds)
    // Each limit is where rounding would reach the next unit: 999.6 is a second, not 1000ms.
    if (ms < 9.995) return fine.format(ms)
    if (ms < 99.95) return some.format(ms)
    if (ms < SECOND - 0.5) return whole.format(ms)
    if (ms < 9.95 * SECOND) return tenths.format(ms / SECOND)
    const all = Math.round(ms / SECOND)
    if (all < 60) return seconds.format(all)
    if (all < 3600) return pair(minutes, Math.floor(all / 60), seconds, all % 60)
    const rounded = Math.round(all / 60)
    return pair(hours, Math.floor(rounded / 60), minutes, rounded % 60)
  }
  known.set(locale, format)
  return format
}

const pair = (large: Intl.NumberFormat, a: number, small: Intl.NumberFormat, b: number) =>
  b === 0 ? large.format(a) : `${large.format(a)} ${small.format(b)}`
