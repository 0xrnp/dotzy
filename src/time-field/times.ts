/** Minutes since midnight of "HH:MM". */
export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

const two = (n: number) => String(n).padStart(2, '0')
export const timeOf = (at: number) => `${two(Math.floor(at / 60))}:${two(at % 60)}`

export interface Limits {
  min?: string | undefined
  max?: string | undefined
  step?: number | undefined
}

/** A `min` later than `max` is a range over midnight. */
export function inRange(at: number, { min, max }: Limits): boolean {
  const early = min !== undefined && at < minutesOf(min)
  const late = max !== undefined && at > minutesOf(max)
  const overnight = min !== undefined && max !== undefined && minutesOf(min) > minutesOf(max)
  return overnight ? !(early && late) : !(early || late)
}

export const onStep = (at: number, { min, step }: Limits) =>
  !step || (at - minutesOf(min ?? '00:00')) % step === 0

const minutesIn = (hour: number, limits: Limits) =>
  Array.from({ length: 60 }, (_, minute) => hour * 60 + minute).filter((at) => onStep(at, limits))

/** More than this is a wall of numbers. Then only every fifth minute is offered. */
const MOST = 12

/** The times to offer within an hour, also those out of range. Any other can still be typed. */
export function offered(hour: number, limits: Limits): number[] {
  const all = minutesIn(hour, limits)
  const round = all.filter((at) => at % 5 === 0)
  return all.length > MOST && round.length > 0 ? round : all
}

/** Where to go within an hour: the same minute, or the nearest that is allowed. */
export function nearest(hour: number, minute: number, limits: Limits): number | undefined {
  const wanted = hour * 60 + minute
  return minutesIn(hour, limits)
    .filter((at) => inRange(at, limits))
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0]
}
