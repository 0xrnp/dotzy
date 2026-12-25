import type { Box } from './geometry'
import type { Way } from './way'

type Axis = 'x' | 'y'
const ACROSS: Record<Axis, Axis> = { x: 'y', y: 'x' }

/** One or more pieces that stay on one line: a piece of a link, or of links to the same place. */
interface Strip {
  /** The link, and the number of the corner where the piece starts. */
  pieces: { link: number; corner: number }[]
  bundle: string
  /** Where it is, and the room it has. */
  at: number
  min: number
  max: number
  /** From where to where it runs. */
  start: number
  end: number
  /** What is joined to it: at which place, and to which side it leads. */
  arms: { at: number; side: number }[]
}

/** Space between two links beside each other, less when there are too many. */
const APART = [14, 11, 8, 6, 4, 2]
/** The least space between a link and a node. */
const NEAR = 9
/** Two pieces that end this close to each other still look like one. */
const TOUCH = 10
/** What it counts, compared with a crossing, when two links lie on one line. */
const SAME = 8
/** Links that hug something keep this much more space to it, if they can. */
const EASE = 8

const LENGTH: Record<Axis, 'width' | 'height'> = { x: 'width', y: 'height' }

function readStrips(
  ways: readonly Way[],
  bundles: readonly string[],
  boxes: readonly Box[],
  axis: Axis,
): Strip[] {
  const other = ACROSS[axis]
  const strips: Strip[] = []
  ways.forEach(({ corners }, link) => {
    // The first and the last piece are joined to a node, so they stay.
    for (let corner = 1; corner < corners.length - 2; corner++) {
      const [before, a, b, after] = corners.slice(corner - 1, corner + 3)
      if (!before || !a || !b || !after || a[axis] !== b[axis]) continue
      const at = a[axis]
      const [start, end] = [Math.min(a[other], b[other]), Math.max(a[other], b[other])]
      let [min, max] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]
      for (const box of boxes) {
        const low = box[other] - NEAR
        const high = box[other] + box[LENGTH[other]] + NEAR
        if (low >= end || high <= start) continue
        if (box[axis] + box[LENGTH[axis]] <= at)
          min = Math.max(min, box[axis] + box[LENGTH[axis]] + NEAR)
        else if (box[axis] >= at) max = Math.min(max, box[axis] - NEAR)
      }
      // The pieces at the ends keep their length, because marks are drawn on them.
      if (corner === 1) {
        if (before[axis] < at) min = Math.max(min, Math.min(at, before[axis] + 22))
        else max = Math.min(max, Math.max(at, before[axis] - 22))
      }
      if (corner === corners.length - 3) {
        if (after[axis] < at) min = Math.max(min, Math.min(at, after[axis] + 22))
        else max = Math.min(max, Math.max(at, after[axis] - 22))
      }
      strips.push({
        pieces: [{ link, corner }],
        bundle: bundles[link] ?? '',
        at,
        min: Math.min(min, at),
        max: Math.max(max, at),
        start,
        end,
        arms: [
          { at: a[other], side: Math.sign(before[axis] - at) },
          { at: b[other], side: Math.sign(after[axis] - at) },
        ],
      })
    }
  })
  return strips
}

const inReach = (a: Strip, b: Strip) =>
  a.start < b.end + TOUCH && b.start < a.end + TOUCH && a.min <= b.max && b.min <= a.max

/** Links to the same place become one trunk where they run beside each other. */
function mergeBundles(strips: readonly Strip[]): Strip[] {
  const merged: Strip[] = []
  for (const strip of strips) {
    let one = strip
    for (let found = true; found; ) {
      found = false
      const i = merged.findIndex(
        (other) =>
          other.bundle === one.bundle &&
          inReach(other, one) &&
          !other.pieces.some(({ link }) => one.pieces.some((piece) => piece.link === link)),
      )
      const [other] = i < 0 ? [] : merged.splice(i, 1)
      if (!other) break
      found = true
      one = {
        pieces: [...other.pieces, ...one.pieces],
        bundle: one.bundle,
        at: Math.min(Math.max(other.at, one.min), one.max),
        min: Math.max(other.min, one.min),
        max: Math.min(other.max, one.max),
        start: Math.min(other.start, one.start),
        end: Math.max(other.end, one.end),
        arms: [...other.arms, ...one.arms],
      }
    }
    merged.push(one)
  }
  return merged
}

/** What it costs when `a` lies before `b`: links that cross, or worse, lie on each other. */
function toll(a: Strip, b: Strip): number {
  let cost = 0
  for (const { at, side } of a.arms) {
    if (side <= 0) continue
    if (at > b.start && at < b.end) cost++
    for (const arm of b.arms) if (arm.side < 0 && Math.abs(arm.at - at) < 5) cost += SAME
  }
  for (const { at, side } of b.arms) if (side < 0 && at > a.start && at < a.end) cost++
  return cost
}

/** An order in which as few links as possible cross. */
function inTurn(strips: readonly Strip[], pairs: readonly (readonly [number, number])[]): number[] {
  // For every strip, how much it wants to be before each of the others.
  const pull = strips.map(() => new Map<number, number>())
  for (const [i, j] of pairs) {
    const [a, b] = [strips[i], strips[j]]
    if (!a || !b) continue
    const sameLink = a.pieces.some(({ link }) => b.pieces.some((piece) => piece.link === link))
    // Two pieces of one link never change places, or it would run back over itself.
    const wish = sameLink ? Math.sign(b.at - a.at) * 1000 : toll(b, a) - toll(a, b)
    pull[i]?.set(j, wish)
    pull[j]?.set(i, -wish)
  }
  const left = new Set(strips.keys())
  const score = pull.map((wishes) => [...wishes.values()].reduce((sum, wish) => sum + wish, 0))
  const order: number[] = []
  while (left.size > 0) {
    let next = -1
    for (const i of left) {
      const more = (score[i] ?? 0) - (score[next] ?? Number.NEGATIVE_INFINITY)
      if (next < 0 || more > 0 || (more === 0 && (strips[i]?.at ?? 0) < (strips[next]?.at ?? 0)))
        next = i
    }
    left.delete(next)
    order.push(next)
    for (const [other, wish] of pull[next] ?? []) score[other] = (score[other] ?? 0) + wish
  }
  return order
}

/** Gives the strips of one axis a lane each. */
function spreadAxis(
  ways: readonly Way[],
  bundles: readonly string[],
  boxes: readonly Box[],
  axis: Axis,
): void {
  const strips = mergeBundles(readStrips(ways, bundles, boxes, axis))
  const pairs: [number, number][] = []
  const near = strips.map((): number[] => [])
  const byStart = strips
    .map((_, i) => i)
    .sort((a, b) => (strips[a]?.start ?? 0) - (strips[b]?.start ?? 0))
  byStart.forEach((i, n) => {
    const a = strips[i]
    if (!a) return
    for (const j of byStart.slice(n + 1)) {
      const b = strips[j]
      if (!b || b.start >= a.end + TOUCH) break
      if (!inReach(a, b)) continue
      pairs.push([i, j])
      near[i]?.push(j)
      near[j]?.push(i)
    }
  })

  // What lies in one channel gets its lanes together.
  const seen = new Set<number>()
  strips.forEach((_, first) => {
    if (seen.has(first)) return
    const channel = [first]
    seen.add(first)
    for (const i of channel) {
      for (const j of near[i] ?? []) {
        if (seen.has(j)) continue
        seen.add(j)
        channel.push(j)
      }
    }
    const place = new Map(channel.map((i, n) => [i, n]))
    const own = channel.flatMap((i) => strips[i] ?? [])
    const order = inTurn(
      own,
      pairs.flatMap(([i, j]): [number, number][] => {
        const [a, b] = [place.get(i), place.get(j)]
        return a === undefined || b === undefined ? [] : [[a, b]]
      }),
    )
    const turn = new Map(order.map((n, i) => [n, i]))
    const beside = own.map((_, n) =>
      (near[channel[n] ?? -1] ?? []).flatMap((j) => place.get(j) ?? []),
    )
    const isBefore = (a: number, b: number) => (turn.get(a) ?? 0) < (turn.get(b) ?? 0)

    // How many have to lie on either side of each.
    const before = own.map(() => 0)
    const after = own.map(() => 0)
    for (const n of order)
      for (const m of beside[n] ?? [])
        if (isBefore(m, n)) before[n] = Math.max(before[n] ?? 0, (before[m] ?? 0) + 1)
    for (const n of order.toReversed())
      for (const m of beside[n] ?? [])
        if (isBefore(n, m)) after[n] = Math.max(after[n] ?? 0, (after[m] ?? 0) + 1)

    const wish = (strip: Strip, n: number, apart: number) => {
      const { min, max, at, arms } = strip
      const low = min + EASE + (before[n] ?? 0) * apart
      const high = max - EASE - (after[n] ?? 0) * apart
      // One that comes back to the side it came from stays close to what it goes around.
      if (arms.every(({ side }) => side <= 0) && Number.isFinite(min)) return low
      if (arms.every(({ side }) => side >= 0) && Number.isFinite(max)) return high
      if (Number.isFinite(min) && Number.isFinite(max))
        return (min + max) / 2 + (((before[n] ?? 0) - (after[n] ?? 0)) / 2) * apart
      return Number.isFinite(min) ? low : Number.isFinite(max) ? high : at
    }

    let places: number[] = []
    for (const apart of APART) {
      const most = own.map(({ max }) => max)
      for (const n of order.toReversed())
        for (const m of beside[n] ?? [])
          if (isBefore(n, m)) most[n] = Math.min(most[n] ?? 0, (most[m] ?? 0) - apart)
      places = own.map(({ at }) => at)
      let fits = true
      for (const n of order) {
        const strip = own[n]
        if (!strip) continue
        let least = strip.min
        for (const m of beside[n] ?? [])
          if (isBefore(m, n)) least = Math.max(least, (places[m] ?? 0) + apart)
        const limit = most[n] ?? 0
        if (least > limit + 0.01) fits = false
        places[n] = Math.max(Math.min(wish(strip, n, apart), limit), least)
        places[n] = Math.min(places[n] ?? 0, strip.max)
      }
      if (fits) break
    }
    own.forEach(({ pieces }, n) => {
      const at = Math.round((places[n] ?? 0) * 2) / 2
      for (const { link, corner } of pieces) {
        const { corners } = ways[link] ?? { corners: [] }
        const [a, b] = [corners[corner], corners[corner + 1]]
        if (!a || !b) continue
        a[axis] = at
        b[axis] = at
      }
    })
  })
}

/**
 * Moves the pieces of links that share a channel onto lanes of their own, in the order in which
 * they cross least. Links with the same name in `bundles` lead to one place and share a lane.
 */
export function spreadLanes(
  ways: readonly Way[],
  bundles: readonly string[],
  boxes: readonly Box[],
): void {
  for (const axis of ['x', 'y', 'x'] as const) spreadAxis(ways, bundles, boxes, axis)
}
