import type { Point } from '../engine/geometry'

/** What stands in a row, from left to right, in pixels. */
export type Taken = readonly [left: number, right: number] | null

export interface RouteEnds {
  /** Where the earlier task ends, and the row that it is in. */
  x: number
  row: number
  /** The later task. */
  left: number
  right: number
  to: number
}

export interface Rows {
  height: number
  /** Where the middle of a bar is in its row, and half of its height. */
  middle: number
  half: number
  takenAt: (row: number) => Taken
}

/** How far a wire goes straight before it turns, and how far it stays from what it passes. */
const OUT = 9
const CLEAR = 6
/** A wire over more rows than this looks only at those near its ends. */
const NEAR = 60

/** Places where a wire can go straight down through the rows between two tasks. */
function wayDown(from: number, to: number, takenAt: Rows['takenAt']): (want: number) => number {
  const taken: [number, number][] = []
  const step = Math.sign(to - from)
  const between = Math.abs(to - from) - 1
  for (let i = 1; i <= between; i++) {
    if (i > NEAR && i <= between - NEAR) i = between - NEAR + 1
    const bar = takenAt(from + i * step)
    if (bar) taken.push([bar[0] - CLEAR, bar[1] + CLEAR])
  }
  taken.sort((a, b) => a[0] - b[0])
  const blocks: [number, number][] = []
  for (const [left, right] of taken) {
    const last = blocks.at(-1)
    if (last && left <= last[1]) last[1] = Math.max(last[1], right)
    else blocks.push([left, right])
  }
  return (want) => {
    const block = blocks.find(([left, right]) => left < want && want < right)
    if (!block) return want
    return want - block[0] < block[1] - want ? block[0] : block[1]
  }
}

/** The corners of a wire from the end of one task to the start of another, around the bars between. */
export function routeOf({ x, row, left, right, to }: RouteEnds, rows: Rows): Point[] {
  const down = Math.sign(to - row)
  const yOf = (at: number) => at * rows.height + rows.middle
  const [y1, y2] = [yOf(row), yOf(to)]
  const near = wayDown(row, to, rows.takenAt)
  const room = Math.min(OUT, (left - x) / 2)

  if (room >= 4) {
    // The rows of both ends are free between them, so it only has to come down somewhere there.
    const [first, last] = [x + room, left - room]
    const at = [near(last), near(first)].find((one) => one >= first && one <= last)
    if (at !== undefined)
      return [
        [x, y1],
        [at, y1],
        [at, y2],
        [left, y2],
      ]
  } else {
    // One follows the other, so it comes in from above.
    const at = Math.min(x + OUT, right - 3)
    if (at >= Math.max(left, x + 2) && near(at) === at)
      return [
        [x, y1],
        [at, y1],
        [at, y2 - down * (rows.half + 1)],
      ]
  }

  // Between the rows there is always room.
  const gapAfter = (at: number, way: number) => (way > 0 ? at + 1 : at) * rows.height
  const [g1, g2] = [gapAfter(row, down), gapAfter(to, -down)]
  const [a, b] = [x + OUT, left - OUT]
  const ways = [near(a), near(b)]
  const cost = (at: number) => Math.abs(at - a) + Math.abs(at - b)
  const at = ways.reduce((best, one) => (cost(one) < cost(best) ? one : best), a === b ? a : b)
  const free = near(at) === at ? at : (ways[1] ?? at)
  return straight([
    [x, y1],
    [a, y1],
    [a, g1],
    [free, g1],
    [free, g2],
    [b, g2],
    [b, y2],
    [left, y2],
  ])
}

/** Without corners that are no corners. */
function straight(corners: readonly Point[]): Point[] {
  const kept: Point[] = []
  for (const corner of corners) {
    const [before, last] = [kept.at(-2), kept.at(-1)]
    if (last && last[0] === corner[0] && last[1] === corner[1]) continue
    const level = (axis: 0 | 1) =>
      before && last && before[axis] === last[axis] && last[axis] === corner[axis]
    if (level(0) || level(1)) kept.pop()
    kept.push(corner)
  }
  return kept
}

export interface Window {
  left: number
  top: number
  right: number
  bottom: number
}

/** The parts of a path of level and upright lines that can be seen. */
export function inside(corners: readonly Point[], window: Window): Point[][] {
  const parts: Point[][] = []
  const clampX = (x: number) => Math.min(window.right, Math.max(window.left, x))
  const clampY = (y: number) => Math.min(window.bottom, Math.max(window.top, y))
  let part: Point[] = []
  corners.forEach((to, i) => {
    const from = corners[i - 1]
    if (!from) return
    const seen =
      Math.max(from[0], to[0]) >= window.left &&
      Math.min(from[0], to[0]) <= window.right &&
      Math.max(from[1], to[1]) >= window.top &&
      Math.min(from[1], to[1]) <= window.bottom
    if (!seen) {
      part = []
      return
    }
    const [a, b]: Point[] = [
      [clampX(from[0]), clampY(from[1])],
      [clampX(to[0]), clampY(to[1])],
    ]
    if (!a || !b) return
    const last = part.at(-1)
    if (last && last[0] === a[0] && last[1] === a[1]) part.push(b)
    else {
      part = [a, b]
      parts.push(part)
    }
  })
  return parts
}

/** Takes the edge off each corner, as the wires of `Canvas` do. */
export function rounded(corners: readonly Point[], radius = 5): Point[] {
  return corners.flatMap((corner, i): Point[] => {
    const [before, after] = [corners[i - 1], corners[i + 1]]
    if (!before || !after) return [corner]
    const towards = (other: Point, most: number): Point => {
      const far = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1
      const part = Math.min(most, far / 2) / far
      return [corner[0] + (other[0] - corner[0]) * part, corner[1] + (other[1] - corner[1]) * part]
    }
    const [a, b] = [towards(before, radius), towards(after, radius)]
    return Array.from({ length: 5 }, (_, step): Point => {
      const t = step / 4
      const s = 1 - t
      return [
        s * s * a[0] + 2 * s * t * corner[0] + t * t * b[0],
        s * s * a[1] + 2 * s * t * corner[1] + t * t * b[1],
      ]
    })
  })
}
