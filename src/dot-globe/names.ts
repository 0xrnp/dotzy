import type { Point } from '../engine/geometry'

export type Side = 'right' | 'left' | 'above' | 'below'

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** A name that goes along with its place. */
export interface Name {
  /** Its place, and if that is in front. */
  x: number
  y: number
  front: boolean
  width: number
  height: number
  /** Pixels from the middle of its place to where it begins. */
  away: number
  /** Where it is, or `null` while there is no room for it. */
  side: Side | null
  /** Seconds until it may look for a side again, so that it does not come and go. */
  rests: number
  /** Where it still can be seen while it fades, and for how many seconds. */
  fading: { side: Side; left: number } | null
}

const meets = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

/** Where a name is on a side of its place. */
export function boxOf({ x, y, width, height, away }: Name, side: Side): Box {
  if (side === 'right') return { left: x + away, top: y - height / 2, width, height }
  if (side === 'left') return { left: x - away - width, top: y - height / 2, width, height }
  const top = side === 'above' ? y - away - height + 3 : y + away - 3
  return { left: x - width / 2, top, width, height }
}

const RESTS = 0.4
/** The time of `--dz-move-settle`, in which a name fades. */
const FADES = 0.25

/**
 * Finds a side for each name where it covers no other name and no other place. While the globe
 * turns, a name keeps its side for as long as there is room, and does not jump to another. A name
 * whose place goes away fades, and nothing takes its room before it is gone. One that something
 * else comes over is gone at once.
 */
export function settle(
  names: readonly Name[],
  {
    width,
    height,
    wires,
    dt,
  }: {
    width: number
    height: number
    wires: () => readonly Point[]
    dt: number
  },
): void {
  const taken: Box[] = []
  let points: readonly Point[] | undefined
  const free = (box: Box, name: Name, room: number) =>
    box.left >= 0 &&
    box.top >= 0 &&
    box.left + box.width <= width &&
    box.top + box.height <= height &&
    !taken.some((other) => meets(box, other)) &&
    !names.some(
      (other) =>
        other !== name &&
        other.front &&
        other.x > box.left - room &&
        other.x < box.left + box.width + room &&
        other.y > box.top - room &&
        other.y < box.top + box.height + room,
    )
  for (const name of names) {
    if (name.fading) {
      name.fading.left -= dt
      if (name.fading.left <= 0 || name.front) name.fading = null
    }
    if (name.side && !name.front) name.fading = { side: name.side, left: FADES }
    if (name.fading) taken.push(boxOf(name, name.fading.side))
  }
  for (const name of names) {
    name.rests = Math.max(0, name.rests - dt)
    if (!name.front) {
      name.side = null
      name.rests = 0
      continue
    }
    if (name.side) {
      const box = boxOf(name, name.side)
      // It needs a little less room to stay than to come.
      if (free(box, name, 1)) {
        taken.push(box)
        continue
      }
      name.side = null
      name.rests = RESTS
    }
    if (name.rests > 0) continue
    points ??= wires()
    let fewest = Number.POSITIVE_INFINITY
    let best: Box | null = null
    const outwards = name.x >= width / 2
    for (const side of outwards ? RIGHT_FIRST : LEFT_FIRST) {
      const box = boxOf(name, side)
      if (!free(box, name, 6)) continue
      let crossed = 0
      for (const [left, top] of points)
        if (meets(box, { left, top, width: 0, height: 0 })) crossed++
      if (crossed >= fewest) continue
      fewest = crossed
      best = box
      name.side = side
    }
    if (best) taken.push(best)
  }
}
const RIGHT_FIRST: readonly Side[] = ['right', 'above', 'below', 'left']
const LEFT_FIRST: readonly Side[] = ['left', 'above', 'below', 'right']
