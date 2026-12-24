import { curve, type Point } from '../engine/geometry'

export interface Size {
  width: number
  height: number
}

export const between = ([ax, ay]: Point, [bx, by]: Point, t: number): Point => [
  ax + (bx - ax) * t,
  ay + (by - ay) * t,
]

/** Where a straight line from the middle of a box towards `to` leaves the box, and `away` further. */
export function leave([x, y]: Point, { width, height }: Size, [tx, ty]: Point, away = 0): Point {
  const dx = tx - x
  const dy = ty - y
  const far = Math.hypot(dx, dy)
  if (far === 0) return [x, y]
  const share = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : width / 2 / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : height / 2 / Math.abs(dy),
  )
  const reach = Math.min(1, share + away / far)
  return [x + dx * reach, y + dy * reach]
}

/** A curve through one control point. */
export function bend([ax, ay]: Point, [mx, my]: Point, [bx, by]: Point, steps = 20): Point[] {
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps
    const s = 1 - t
    return [s * s * ax + 2 * s * t * mx + t * t * bx, s * s * ay + 2 * s * t * my + t * t * by]
  })
}

/** An S-curve that leaves and arrives vertically. */
export const curveDown = ([ax, ay]: Point, [bx, by]: Point): Point[] =>
  curve([ay, ax], [by, bx]).map(([y, x]): Point => [x, y])

/** Moves a line sideways, to its left as it runs. A line that runs back then stays clear of it. */
export function beside([ax, ay]: Point, [bx, by]: Point, apart: number): [Point, Point] {
  const far = Math.hypot(bx - ax, by - ay) || 1
  const [x, y] = [((by - ay) / far) * apart, ((ax - bx) / far) * apart]
  return [
    [ax + x, ay + y],
    [bx + x, by + y],
  ]
}

const QUARTER = Math.PI / 2

/**
 * Turns a line around the node it starts at, like the hand of a clock. A half turn passes below the
 * node. `from` and `to` are its points at the start and the end, seen from the middle of the node.
 */
export function swing(from: readonly Point[], to: readonly Point[], t: number): Point[] {
  const angle = ([x, y]: Point) => Math.atan2(y, x)
  const [first, last] = [angle(from.at(-1) ?? [1, 0]), angle(to.at(-1) ?? [1, 0])]
  let turn = Math.atan2(Math.sin(last - first), Math.cos(last - first))
  if (Math.abs(turn) > 1.6 * QUARTER) {
    const below = Math.abs(first) < QUARTER ? 1 : -1
    if (Math.sign(turn) !== below) turn += below * 4 * QUARTER
  }
  return to.map((end, i) => {
    const start = from[i] ?? end
    // Its own angle, close to that of the whole line, so a bent line stays bent.
    const own = angle(start) - first
    const rest = angle(end) - last
    const bent = (n: number) => Math.atan2(Math.sin(n), Math.cos(n))
    const at = first + turn * t + bent(own) * (1 - t) + bent(rest) * t
    const far = Math.hypot(...start) * (1 - t) + Math.hypot(...end) * t
    return [Math.cos(at) * far, Math.sin(at) * far]
  })
}
