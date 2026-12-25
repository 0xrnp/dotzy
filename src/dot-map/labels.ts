import type { Point } from '../engine/geometry'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

export type Side = 'right' | 'left' | 'above' | 'below'

const meets = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

function boxAt(side: Side, { x, y, width, height }: Named, away: number): Box {
  if (side === 'right') return { left: x + away, top: y - height / 2, width, height }
  if (side === 'left') return { left: x - away - width, top: y - height / 2, width, height }
  const top = side === 'above' ? y - away - height + 3 : y + away - 3
  return { left: x - width / 2, top, width, height }
}

export interface Named {
  x: number
  y: number
  width: number
  height: number
}

interface Room {
  width: number
  height: number
  /** Pixels from the middle of a place to its name. */
  away: number
  /** Points of the wires. A name goes where the fewest of them are. */
  wires: readonly Point[]
}

/**
 * Finds a side for every name where it covers no other name and no other place. `null` when there is
 * none, and then the name shows only when it is pointed at.
 */
export function placeLabels(
  names: readonly Named[],
  { width, height, away, wires }: Room,
): ({ side: Side; box: Box } | null)[] {
  const dots = names.map(({ x, y }): Box => ({ left: x - 5, top: y - 5, width: 10, height: 10 }))
  const taken: Box[] = []
  return names.map((name, i) => {
    let best: { side: Side; box: Box; crossed: number } | null = null
    for (const side of ['right', 'left', 'above', 'below'] as const) {
      const box = boxAt(side, name, away)
      const inside =
        box.left >= 0 &&
        box.top >= 0 &&
        box.left + box.width <= width &&
        box.top + box.height <= height
      const free =
        !taken.some((other) => meets(box, other)) &&
        !dots.some((dot, k) => k !== i && meets(box, dot))
      if (!inside || !free) continue
      const crossed = wires.filter(([left, top]) =>
        meets(box, { left, top, width: 0, height: 0 }),
      ).length
      if (!best || crossed < best.crossed) best = { side, box, crossed }
    }
    if (best) taken.push(best.box)
    return best
  })
}
