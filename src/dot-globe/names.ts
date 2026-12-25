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
  /** Where it is, or `null` while there is no room for it. */
  side: Side | null
  /** Seconds until it may look for a side again, so that it does not come and go. */
  rests: number
}

const meets = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

/** Where a name is on a side of its place, whose middle is `away` pixels from it. */
export function boxOf({ x, y, width, height }: Name, side: Side, away: number): Box {
  if (side === 'right') return { left: x + away, top: y - height / 2, width, height }
  if (side === 'left') return { left: x - away - width, top: y - height / 2, width, height }
  const top = side === 'above' ? y - away - height + 3 : y + away - 3
  return { left: x - width / 2, top, width, height }
}

const RESTS = 0.4

/**
 * Finds a side for each name where it covers no other name and no other place. While the globe
 * turns, a name keeps its side for as long as there is room, and does not jump to another.
 */
export function settle(
  names: readonly Name[],
  {
    width,
    height,
    away,
    wires,
    dt,
  }: {
    width: number
    height: number
    away: number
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
    name.rests = Math.max(0, name.rests - dt)
    if (!name.front) {
      name.side = null
      name.rests = 0
      continue
    }
    if (name.side) {
      const box = boxOf(name, name.side, away)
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
      const box = boxOf(name, side, away)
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
