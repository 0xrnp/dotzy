import type { Slot } from '../wire-graph/layout'

export interface Segment {
  /** In a column, and in the next one to the right. */
  left: Slot
  right: Slot
  value: number
}

const SWEEPS = 20

/**
 * Orders the places of every column so that little crosses: two thick flows that cross cost more
 * than many thin ones. Barycentre method: a place moves to the average height of what it is
 * connected with, weighed by the amount, back and forth. The best order that was met is kept.
 */
export function untangle(
  columns: readonly (readonly Slot[])[],
  segments: readonly Segment[],
): Slot[][] {
  const height = new Map<Slot, number>()
  const at = (slot: Slot) => height.get(slot) ?? 0
  const measure = (column: readonly Slot[]) => {
    column.forEach((slot, i) => {
      height.set(slot, (i + 0.5) / column.length)
    })
  }
  const beside = {
    left: new Map<Slot, [Slot, number][]>(),
    right: new Map<Slot, [Slot, number][]>(),
  }
  const between: Segment[][] = columns.map(() => [])
  for (const segment of segments) {
    const { left, right, value } = segment
    beside.right.set(left, [...(beside.right.get(left) ?? []), [right, value]])
    beside.left.set(right, [...(beside.left.get(right) ?? []), [left, value]])
    between[left.column]?.push(segment)
  }

  /**
   * Taken by start, each flow crosses those before it that end lower. A tree of sums adds those up
   * without comparing pairs.
   */
  const crossings = () => {
    let cost = 0
    between.forEach((list, i) => {
      const size = columns[i + 1]?.length ?? 0
      const placeOf = (slot: Slot) => Math.round(at(slot) * size + 0.5)
      const ends = new Float64Array(size + 1)
      const sorted = list.toSorted((a, b) => at(a.left) - at(b.left) || at(a.right) - at(b.right))
      let all = 0
      for (const { right, value } of sorted) {
        let higher = 0
        for (let n = placeOf(right); n > 0; n -= n & -n) higher += ends[n] ?? 0
        cost += value * (all - higher)
        all += value
        for (let n = placeOf(right); n <= size; n += n & -n) ends[n] = (ends[n] ?? 0) + value
      }
    })
    return cost
  }

  let order = columns.map((column) => [...column])
  order.forEach(measure)
  let best = order
  let least = crossings()
  for (let sweep = 0; sweep < SWEEPS && least > 0; sweep++) {
    // The first one goes from right to left: where things end up says more than where they begin.
    const near = sweep % 2 === 0 ? beside.right : beside.left
    order = order.map((column) => [...column])
    for (const column of sweep % 2 === 0 ? order.toReversed() : order) {
      const want = new Map(
        column.map((slot) => {
          const list = near.get(slot) ?? []
          const sum = list.reduce((total, [, value]) => total + value, 0)
          const middle = list.reduce((total, [other, value]) => total + at(other) * value, 0) / sum
          return [slot, sum > 0 ? middle : at(slot)]
        }),
      )
      column.sort((a, b) => (want.get(a) ?? 0) - (want.get(b) ?? 0))
      measure(column)
    }
    const cost = crossings()
    if (cost < least) {
      least = cost
      best = order
    }
  }
  return best
}
