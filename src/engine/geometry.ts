export type Point = readonly [x: number, y: number]

/** A path resampled at even distances, so `progress` along it is linear. */
export interface Track {
  readonly points: readonly Point[]
  readonly length: number
}

/** A position on a track and the unit normal there. */
export interface Spot {
  x: number
  y: number
  nx: number
  ny: number
}

const SPACING = 6

export function makeTrack(path: readonly Point[]): Track {
  const first = path[0] ?? [0, 0]
  const distances = [0]
  let total = 0
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1] ?? first
    const [bx, by] = path[i] ?? first
    total += Math.hypot(bx - ax, by - ay)
    distances.push(total)
  }
  if (total === 0) return { points: [first, first], length: 0 }

  const count = Math.max(8, Math.round(total / SPACING))
  const points: Point[] = []
  let j = 1
  for (let i = 0; i <= count; i++) {
    const want = (total * i) / count
    while (j < path.length - 1 && (distances[j] ?? 0) < want) j++
    const from = distances[j - 1] ?? 0
    const span = (distances[j] ?? 0) - from || 1
    const t = (want - from) / span
    const [ax, ay] = path[j - 1] ?? first
    const [bx, by] = path[j] ?? first
    points.push([ax + (bx - ax) * t, ay + (by - ay) * t])
  }
  return { points, length: total }
}

/** Writes into `out`, because painters call this thousands of times a frame. */
export function spotAt(track: Track, distance: number, out: Spot): Spot {
  const last = track.points.length - 1
  const at = track.length === 0 ? 0 : Math.min(1, Math.max(0, distance / track.length)) * last
  const i = Math.min(last - 1, Math.floor(at))
  const [ax, ay] = track.points[i] ?? [0, 0]
  const [bx, by] = track.points[i + 1] ?? [ax, ay]
  const dx = bx - ax
  const dy = by - ay
  const size = Math.hypot(dx, dy) || 1
  out.x = ax + dx * (at - i)
  out.y = ay + dy * (at - i)
  out.nx = -dy / size
  out.ny = dx / size
  return out
}

/** An S-curve that leaves and arrives horizontally. */
export function curve([ax, ay]: Point, [bx, by]: Point, steps = 20): Point[] {
  const middle = (ax + bx) / 2
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps
    const s = 1 - t
    return [
      s ** 3 * ax + 3 * s * s * t * middle + 3 * s * t * t * middle + t ** 3 * bx,
      s ** 3 * ay + 3 * s * s * t * ay + 3 * s * t * t * by + t ** 3 * by,
    ]
  })
}

/**
 * Like `Math.max(start, ...values)`, which throws when there are more values than fit on the call
 * stack. For what grows with the data of a page.
 */
export function largest(values: Iterable<number>, start = Number.NEGATIVE_INFINITY): number {
  let most = start
  for (const value of values) if (value > most) most = value
  return most
}

export function smallest(values: Iterable<number>): number {
  let least = Number.POSITIVE_INFINITY
  for (const value of values) if (value < least) least = value
  return least
}
