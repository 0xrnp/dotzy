/** Places of dots, one number each. */
export interface Places {
  readonly x: Float32Array
  readonly y: Float32Array
}

/** Which dot goes where. When there are more of one side, some of the other are there several times. */
export interface Pairs {
  readonly from: Uint32Array
  readonly to: Uint32Array
}

/** Puts the `rank` smallest first, without sorting the rest. */
function part(order: Uint32Array, key: Float32Array, left: number, right: number, rank: number) {
  const keyAt = (at: number) => key[order[at] ?? 0] ?? 0
  while (left < right) {
    const pivot = keyAt((left + right) >> 1)
    let low = left
    let high = right
    while (low <= high) {
      while (keyAt(low) < pivot) low++
      while (keyAt(high) > pivot) high--
      if (low > high) break
      const kept = order[low] ?? 0
      order[low++] = order[high] ?? 0
      order[high--] = kept
    }
    if (rank <= high) right = high
    else if (rank >= low) left = low
    else return
  }
}

/** One side: the dots in the order they are parted in, and what they are parted by. */
function side({ x, y }: Places) {
  // A little of the other direction, so that dots in one column are always parted the same way.
  // Without it a shape that did not change would send its dots to each other's places.
  const across = x.map((n, i) => n + (y[i] ?? 0) * 1e-3)
  const down = y.map((n, i) => n + (x[i] ?? 0) * 1e-3)
  return { order: Uint32Array.from({ length: x.length }, (_, i) => i), across, down }
}

function reach(order: Uint32Array, key: Float32Array, start: number, end: number): number {
  let least = Number.POSITIVE_INFINITY
  let most = Number.NEGATIVE_INFINITY
  for (let i = start; i < end; i++) {
    const at = key[order[i] ?? 0] ?? 0
    if (at < least) least = at
    if (at > most) most = at
  }
  return most - least
}

/**
 * Finds a short way for every dot. Both sides are cut in halves again and again, across or down,
 * and what is in the same piece at the end belongs together. It is not the shortest way of all, but
 * neighbours stay neighbours, and 5,000 dots take about two milliseconds instead of minutes.
 */
export function pair(from: Places, to: Places): Pairs {
  const [a, b] = [side(from), side(to)]
  const [many, some] = [a.order.length, b.order.length]
  const length = many === 0 || some === 0 ? 0 : Math.max(many, some)
  const pairs = { from: new Uint32Array(length), to: new Uint32Array(length) }
  let at = 0
  const cut = (startA: number, endA: number, startB: number, endB: number) => {
    const [inA, inB] = [endA - startA, endB - startB]
    if (inA === 1 || inB === 1) {
      for (let i = 0; i < Math.max(inA, inB); i++) {
        pairs.from[at] = a.order[startA + Math.min(i, inA - 1)] ?? 0
        pairs.to[at++] = b.order[startB + Math.min(i, inB - 1)] ?? 0
      }
      return
    }
    const wide = reach(a.order, a.across, startA, endA) + reach(b.order, b.across, startB, endB)
    const tall = reach(a.order, a.down, startA, endA) + reach(b.order, b.down, startB, endB)
    const key = wide >= tall ? 'across' : 'down'
    const halfA = inA >> 1
    // The same share of both, and at least one dot in each half.
    const halfB = Math.min(inB - 1, Math.max(1, Math.round((inB * halfA) / inA)))
    part(a.order, a[key], startA, endA - 1, startA + halfA)
    part(b.order, b[key], startB, endB - 1, startB + halfB)
    cut(startA, startA + halfA, startB, startB + halfB)
    cut(startA + halfA, endA, startB + halfB, endB)
  }
  if (length > 0) cut(0, many, 0, some)
  return pairs
}
