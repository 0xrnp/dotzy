import type { Point } from '../engine/geometry'

export type WireBeamSide = 'top' | 'right' | 'bottom' | 'left'

/** Clockwise, as the places along an edge are counted. */
const SIDES: readonly WireBeamSide[] = ['top', 'right', 'bottom', 'left']

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
  /** All of it is scrolled out of sight, and this is the edge where it went. */
  cut?: boolean | undefined
}

/** One end of a wire: the box it is at, the side it should take, and the box at the other end. */
export interface End {
  /** The same for all ends at one element. */
  element: unknown
  box: Box
  other: Box
  side: WireBeamSide
}

/** Pixels between two wires that leave the same side. */
const APART = 14
/** Pixels between an element and its wire. */
const AWAY = 3
/** Another side has to be this much better, or a wire would jump there and back during a drag. */
const BETTER = 14

const middle = ({ left, top, right, bottom }: Box): Point => [
  (left + right) / 2,
  (top + bottom) / 2,
]

/** The side that looks at the other box, if there is room between the two. */
export function facing(box: Box, other: Box, before?: WireBeamSide): WireBeamSide {
  if (before && (box.cut || other.cut)) return before
  const free: Record<WireBeamSide, number> = {
    right: other.left - box.right,
    left: box.left - other.right,
    bottom: other.top - box.bottom,
    top: box.top - other.bottom,
  }
  let best: WireBeamSide = 'right'
  for (const side of ['left', 'bottom', 'top'] as const) if (free[side] > free[best]) best = side
  return before && free[before] + BETTER >= free[best] ? before : best
}

/**
 * Where every end is on the edge of its box. A number from 0 to 4: the side, clockwise from the
 * top, and how far along it. Ends on one side stand next to each other, in the order of where they
 * lead, so that they do not cross.
 */
export function spread(ends: readonly End[]): number[] {
  const groups = new Map<unknown, Map<WireBeamSide, number[]>>()
  ends.forEach(({ element, side }, i) => {
    const sides = groups.get(element) ?? new Map<WireBeamSide, number[]>()
    groups.set(element, sides)
    sides.set(side, [...(sides.get(side) ?? []), i])
  })
  const places = ends.map(() => 0)
  for (const sides of groups.values()) {
    for (const [side, group] of sides) {
      const upright = side === 'left' || side === 'right'
      // By the angle, so that of two in the same direction the nearer one is on the outside.
      const leadsTo = (i: number) => {
        const { box, other } = ends[i] ?? { box: NOWHERE, other: NOWHERE }
        const [x, y] = middle(box)
        const [toX, toY] = middle(other)
        const ahead =
          (upright ? toX - x : toY - y) * (side === 'right' || side === 'bottom' ? 1 : -1)
        return Math.atan2(upright ? toY - y : toX - x, ahead)
      }
      const order = group.toSorted((a, b) => leadsTo(a) - leadsTo(b) || a - b)
      order.forEach((end, i) => {
        const { box } = ends[end] ?? { box: NOWHERE }
        const length = upright ? box.bottom - box.top : box.right - box.left
        const apart = Math.min(APART, length / (order.length + 1))
        const share = 0.5 + (length > 0 ? ((i - (order.length - 1) / 2) * apart) / length : 0)
        const forward = side === 'top' || side === 'right'
        places[end] = SIDES.indexOf(side) + (forward ? share : 1 - share)
      })
    }
  }
  return places
}

const NOWHERE: Box = { left: 0, top: 0, right: 0, bottom: 0 }

/** The way out of a side, as an angle. */
export const outOf = (side: WireBeamSide): number => ((SIDES.indexOf(side) - 1) * Math.PI) / 2

/** The point at a place on the edge of a box, a little outside of it. */
export function edgeAt({ left, top, right, bottom }: Box, place: number, angle: number): Point {
  const at = ((place % 4) + 4) % 4
  const share = at % 1
  const x = [left + (right - left) * share, right, right - (right - left) * share, left]
  const y = [top, top + (bottom - top) * share, bottom, bottom - (bottom - top) * share]
  const side = Math.floor(at)
  return [(x[side] ?? left) + Math.cos(angle) * AWAY, (y[side] ?? top) + Math.sin(angle) * AWAY]
}

/** `value` a share closer to `to`, the short way round a circle that is `around` long. */
export function turnTo(value: number, to: number, around: number, share: number): number {
  const ahead = ((((to - value) % around) + 1.5 * around) % around) - around / 2
  return Math.abs(ahead) < around * 0.0005 ? to : value + ahead * share
}

/** How far a wire goes straight on before it bends. */
function handle([ax, ay]: Point, [bx, by]: Point, angle: number, bow: number): number {
  const [dx, dy] = [bx - ax, by - ay]
  const ahead = dx * Math.cos(angle) + dy * Math.sin(angle)
  // Half the way makes the curve of a `WireGraph`. One that has to turn back needs room for it.
  const straight = ahead > 0 ? ahead / 2 : 0
  const turns =
    Math.min(90, Math.hypot(dx, dy) * 0.3) * (ahead > 40 ? 0 : 1 - Math.max(0, ahead) / 40)
  return bow * (straight + turns)
}

/** A curve that leaves at one angle and arrives at another. `bow` 0 is a straight line. */
export function beam(
  from: Point,
  leaves: number,
  to: Point,
  arrives: number,
  bow: number,
  steps = 24,
): Point[] {
  if (bow === 0) return [from, to]
  const out = handle(from, to, leaves, bow)
  const back = handle(to, from, arrives, bow)
  const a: Point = [from[0] + Math.cos(leaves) * out, from[1] + Math.sin(leaves) * out]
  const b: Point = [to[0] + Math.cos(arrives) * back, to[1] + Math.sin(arrives) * back]
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps
    const s = 1 - t
    const [p, q, r, u] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
    return [
      p * from[0] + q * a[0] + r * b[0] + u * to[0],
      p * from[1] + q * a[1] + r * b[1] + u * to[1],
    ]
  })
}
