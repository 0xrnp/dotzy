import { makeTrack, type Point, type Track } from '../engine/geometry'

/** The points of one line. `null` is a missing value, and the line never crosses it. */
export type Dots = readonly (Point | null)[]

/** The stretches of a line between missing values. */
export function runs(points: Dots): Point[][] {
  const all: Point[][] = []
  let run: Point[] | null = null
  for (const point of points) {
    if (!point) run = null
    else if (run) run.push(point)
    else {
      run = [point]
      all.push(run)
    }
  }
  return all
}

/**
 * Which points to draw: the first, lowest, highest and last of every column `size` wide, so a
 * spike one point wide is still there at its full height. One missing value is kept for every gap.
 *
 * Give `places` that do not depend on what else is shown. Then a window sliding over the data
 * keeps the same points from one step to the next, and the line does not shimmer.
 */
export function thin(places: readonly number[], points: Dots, size: number): number[] {
  const column = (i: number) => Math.floor((places[i] ?? 0) / size)
  const y = (i: number) => points[i]?.[1] ?? 0
  const kept: number[] = []
  let i = 0
  while (i < points.length) {
    if (!points[i]) {
      if (i === 0 || points[i - 1]) kept.push(i)
      i++
      continue
    }
    const first = i
    let low = i
    let high = i
    for (; i < points.length && points[i] && column(i) === column(first); i++) {
      if (y(i) < y(low)) low = i
      if (y(i) > y(high)) high = i
    }
    kept.push(...new Set([first, Math.min(low, high), Math.max(low, high), i - 1]))
  }
  return kept
}

/** Thins only as much as it takes to keep the drawn line under `limit` pixels. */
export function thinTo(places: readonly number[], points: Dots, limit: number): number[] {
  for (let size = 3; ; size *= 1.5) {
    const kept = thin(places, points, size)
    let length = 0
    kept.forEach((at, k) => {
      const a = points[kept[k - 1] ?? -1]
      const b = points[at]
      if (a && b) length += Math.hypot(b[0] - a[0], b[1] - a[1])
    })
    if (length <= limit || size > 48) return kept
  }
}

/**
 * Curves between points without passing them: a peak stays the peak, and the line never bulges
 * below zero between two zeros. The tangents are Steffen's (1990), as in d3's curveMonotoneX.
 */
export function smooth(path: readonly Point[]): Point[] {
  if (path.length < 3) return [...path]
  const slopes = path.slice(1).map(([x, y], i) => {
    const [px, py] = path[i] ?? [x, y]
    return x > px ? (y - py) / (x - px) : 0
  })
  const tangents = path.map(([x], i) => {
    const before = slopes[i - 1]
    const after = slopes[i]
    if (before === undefined || after === undefined || before * after <= 0) return 0
    const left = x - (path[i - 1]?.[0] ?? x)
    const right = (path[i + 1]?.[0] ?? x) - x
    const middle = Math.abs((before * right + after * left) / (left + right || 1))
    return 2 * Math.sign(before) * Math.min(Math.abs(before), Math.abs(after), middle / 2)
  })
  const last = path.length - 1
  tangents[0] = (3 * (slopes[0] ?? 0) - (tangents[1] ?? 0)) / 2
  tangents[last] = (3 * (slopes[last - 1] ?? 0) - (tangents[last - 1] ?? 0)) / 2

  const curved: Point[] = []
  path.forEach(([bx, by], i) => {
    const [ax, ay] = path[i - 1] ?? [bx, by]
    const width = bx - ax
    const steps = Math.max(1, Math.ceil(width / 3))
    for (let s = i === 0 ? steps : 1; s <= steps; s++) {
      const t = s / steps
      const u = 1 - t
      const out = (width * (tangents[i - 1] ?? 0)) / 3
      const into = (width * (tangents[i] ?? 0)) / 3
      curved.push([
        ax + width * t,
        u ** 3 * ay + 3 * u * u * t * (ay + out) + 3 * u * t * t * (by - into) + t ** 3 * by,
      ])
    }
  })
  return curved
}

/** The part of a path between two places along x, cut exactly there. */
export function clip(path: readonly Point[], left: number, right: number): Point[] {
  const inside: Point[] = []
  path.forEach((point, i) => {
    const before = path[i - 1]
    if (before) {
      for (const edge of [left, right]) {
        if (before[0] < edge !== point[0] < edge && before[0] !== edge && point[0] !== edge) {
          const t = (edge - before[0]) / (point[0] - before[0])
          inside.push([edge, before[1] + (point[1] - before[1]) * t])
        }
      }
    }
    if (point[0] >= left && point[0] <= right) inside.push(point)
  })
  return inside
}

const FINE = 3
/** Tracks have a point every 6 pixels, which cuts the tip off a sharp peak. This has one every 2. */
export function fineTrack(path: readonly Point[]): Track {
  const { points, length } = makeTrack(path.map(([x, y]): Point => [x * FINE, y * FINE]))
  return { points: points.map(([x, y]): Point => [x / FINE, y / FINE]), length: length / FINE }
}

/** Cuts a track into dashes. `pattern` is a dash, a space, a dash, a space, in pixels. */
export function dash(track: Track, pattern: readonly number[]): Track[] {
  const spacing = track.length / (track.points.length - 1)
  if (!(spacing > 0)) return [track]
  const dashes: Track[] = []
  let at = 0
  for (let k = 0; at < track.points.length - 1; k++) {
    const size = Math.max(1, Math.round((pattern[k % pattern.length] ?? 1) / spacing))
    if (k % 2 === 0) {
      const points = track.points.slice(at, at + size + 1)
      dashes.push({ points, length: (points.length - 1) * spacing })
    }
    at += size
  }
  return dashes
}

/** How much of a track lies before `x`. A track here never goes back in x. */
export function shareAt({ points }: Track, x: number): number {
  let low = 0
  let high = points.length - 1
  if ((points[high]?.[0] ?? 0) <= x) return 1
  while (low < high) {
    const middle = (low + high) >> 1
    if ((points[middle]?.[0] ?? 0) < x) low = middle + 1
    else high = middle
  }
  return low / (points.length - 1)
}

/** The point of a line at `at` along `xs`, between its neighbours. Nothing past its ends or in a gap. */
export function pointAt(xs: readonly number[], points: Dots, at: number): Point | null {
  let low = 0
  let high = xs.length - 1
  if (high < 0 || at < (xs[0] ?? 0) || at > (xs[high] ?? 0)) return null
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if ((xs[middle] ?? 0) <= at) low = middle
    else high = middle
  }
  const from = xs[low] ?? 0
  const to = xs[high] ?? 0
  const t = to > from ? (at - from) / (to - from) : 1
  const a = points[low]
  const b = points[high]
  if (t === 0) return a ?? null
  if (t === 1) return b ?? null
  return a && b ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : null
}
