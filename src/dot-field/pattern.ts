import { noise, smooth } from '../engine/painters/shared'

export type DotFieldPattern = 'still' | 'wave' | 'rain'

/** Rows a second that a drop falls, for the slowest one. */
const FALL = 5
/** Rows of light behind a drop. */
const TAIL = 9
/** Rows between two drops in one column, at the least. */
const DRY = 34

/** How much a dot is lifted out of the quiet by the pattern, from 0 to 1. */
export function lift(pattern: DotFieldPattern, x: number, y: number, time: number): number {
  if (pattern === 'wave') {
    // Two swells that cross, so it never looks like a machine.
    const long = Math.sin(x * 0.17 + y * 0.09 - time * 0.9)
    const short = Math.sin(x * -0.06 + y * 0.21 - time * 0.6 + 2)
    return smooth((long + short) / 4 + 0.42) ** 1.6
  }
  if (pattern === 'rain') {
    // Only some columns, each with a pace of its own.
    if (noise(x * 1.7) > 0.42) return 0
    const round = DRY + noise(x * 5.3) * 40
    const at = (time * FALL * (1 + noise(x * 3.1)) + noise(x * 7.9) * round) % round
    const behind = at - (y % round)
    const since = behind < 0 ? behind + round : behind
    return since < TAIL ? (1 - since / TAIL) ** 1.7 : 0
  }
  return 0
}

/** Seconds a ring takes until nothing is left of it. */
export const RING_SECONDS = 1.5
/** Pixels a second, at first. */
const SPEED = 430
const THICK = 34

/** How much a ring lifts a dot that is `far` pixels from where it began, `age` seconds ago. */
export function ringLift(far: number, age: number): number {
  const share = age / RING_SECONDS
  if (share >= 1) return 0
  const front = SPEED * age * (1 - share * 0.35)
  const near = 1 - Math.abs(far - front) / THICK
  return near <= 0 ? 0 : smooth(near) * (1 - share) ** 1.4
}

/** Pixels around a line of text where the dots stay small. */
const AROUND = 7

export interface Grid {
  left: number
  top: number
  columns: number
  rows: number
  gap: number
}

type Line = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** 1 for every dot that is behind a line of text, so that dots step back there and nowhere else. */
export function behind(lines: readonly Line[], { left, top, columns, rows, gap }: Grid) {
  const marks = new Uint8Array(columns * rows)
  const first = (n: number) => Math.max(0, Math.ceil((n - AROUND) / gap - 0.5))
  const last = (n: number, most: number) => Math.min(most - 1, Math.floor((n + AROUND) / gap - 0.5))
  for (const line of lines) {
    const from = first(line.left - left)
    const to = last(line.right - left, columns)
    if (to < from) continue
    for (let y = first(line.top - top); y <= last(line.bottom - top, rows); y++)
      marks.fill(1, y * columns + from, y * columns + to + 1)
  }
  return marks
}
