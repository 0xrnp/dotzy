import { curve, type Point } from '../engine/geometry'
import type { Plan, Sizes } from '../picture/stage'

export const FROM = 'requests'
export const BOX = 'box'
export const SERVICE = 'service'
export const REFUSED = 'refused'
export const IN = 'in'
export const PASS = 'pass'
export const REFUSE = 'refuse'

const EDGE = 4
const AWAY = 5
const GAP = { least: 34, most: 110 }
/** Between the two that a request can end at. */
const APART = 26

/** Requests on the left, the limiter in the middle, and on the right the two ways it can end. */
export function arrangeLimiter(sizes: Sizes, room: number): Plan {
  const [from, box, service, refused] = [FROM, BOX, SERVICE, REFUSED].map(sizes.node) as [
    ReturnType<Sizes['node']>,
    ReturnType<Sizes['node']>,
    ReturnType<Sizes['node']>,
    ReturnType<Sizes['node']>,
  ]
  const ends = Math.max(service.width, refused.width)
  const wide = from.width + box.width + ends + 2 * EDGE
  const gap = Math.min(GAP.most, Math.max(GAP.least, (room - wide) / 2))
  const height = Math.max(box.height, service.height + refused.height + APART) + 2 * EDGE
  const middle = height / 2
  const boxLeft = EDGE + from.width + gap
  const endLeft = boxLeft + box.width + gap
  const serviceY = middle - (APART + service.height) / 2
  const refusedY = middle + (APART + refused.height) / 2
  const out: Point = [boxLeft + box.width + AWAY, middle]
  return {
    width: Math.max(room, wide + 2 * gap),
    height,
    nodes: new Map<string, Point>([
      [FROM, [EDGE + from.width / 2, middle]],
      [BOX, [boxLeft + box.width / 2, middle]],
      [SERVICE, [endLeft + service.width / 2, serviceY]],
      [REFUSED, [endLeft + refused.width / 2, refusedY]],
    ]),
    paths: new Map<string, readonly Point[]>([
      [
        IN,
        [
          [EDGE + from.width + AWAY, middle],
          [boxLeft - AWAY, middle],
        ],
      ],
      [PASS, curve(out, [endLeft - AWAY, serviceY])],
      [REFUSE, curve(out, [endLeft - AWAY, refusedY])],
    ]),
  }
}

export interface Range {
  from: number
  to: number
}

const tidy = (n: number) => Math.round(n * 1e6) / 1e6

/** The part of time that a story needs, in whole units, such as whole windows. */
export function rangeOf(times: readonly number[], unit: number): Range {
  let [first, last] = [0, 0]
  times.forEach((time, i) => {
    first = i === 0 ? time : Math.min(first, time)
    last = i === 0 ? time : Math.max(last, time)
  })
  const from = tidy(Math.floor(tidy(first / unit)) * unit)
  return { from, to: Math.max(tidy(Math.ceil(tidy(last / unit)) * unit), tidy(from + unit)) }
}

const MOST_TICKS = 5

/** Round times inside the range, a few of them. */
export function ticksOf({ from, to }: Range): number[] {
  const least = (to - from) / MOST_TICKS
  const ten = 10 ** Math.floor(Math.log10(least))
  const step = ([1, 2, 5].find((n) => n * ten >= least * 0.999) ?? 10) * ten
  const first = Math.ceil(tidy(from / step))
  const count = Math.floor(tidy(to / step)) - first + 1
  return Array.from({ length: Math.max(0, count) }, (_, i) => tidy((first + i) * step))
}

export interface Moment {
  request: number
  at: number
  passed: boolean
}
export interface Dot extends Moment {
  /** From 0 to 100, from the left. */
  left: number
  /** Dots that would cover each other stand on top of each other. */
  level: number
}

/** Dots of this many percent of the width do not touch on a small screen. */
const WIDE = 2.4
export const LEVELS = 8

/** Where the dot of each request stands. Those that find no place are only counted. */
export function placeDots(moments: readonly Moment[], range: Range) {
  const ends: number[] = []
  const dots: Dot[] = []
  let undrawn = 0
  for (const moment of moments.toSorted((a, b) => a.at - b.at)) {
    const left = percent(moment.at, range)
    if (left < 0 || left > 100) continue
    let level = 0
    while (level < LEVELS && left - (ends[level] ?? -WIDE) < WIDE - 1e-6) level++
    if (level === LEVELS) {
      undrawn++
      continue
    }
    ends[level] = left
    dots.push({ ...moment, left, level })
  }
  return { dots, undrawn }
}

/** With two digits, so a server and every browser write the same. */
export const percent = (at: number, { from, to }: Range) =>
  Math.round(((at - from) / (to - from)) * 1e4) / 100

const MOST_WINDOWS = 24

/** The windows of a fixed window that touch the range. None when they are too many to tell apart. */
export function windowsOf({ from, to }: Range, window: number): Range[] {
  const first = Math.floor(tidy(from / window))
  const count = Math.ceil(tidy(to / window)) - first
  return count > MOST_WINDOWS
    ? []
    : Array.from({ length: count }, (_, i) => ({
        from: tidy((first + i) * window),
        to: tidy((first + i + 1) * window),
      }))
}
