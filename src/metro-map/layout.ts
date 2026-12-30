import type { Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Box } from './names'
import type { MetroStation, Track } from './read'

/** Pixels between two lines that run beside each other. */
export const APART = 12
/** Pixels that a corner is rounded by. */
const ROUND = 14

/** One place of the grid further along a line. */
interface Step {
  from: Point
  to: Point
  /** Which hop of the line it belongs to. */
  hop: number
}

/** Where a line passes a place: a point before it and one after it, which are often the same. */
interface Pass {
  at: Point
  before: Point
  after: Point
}

export interface MetroPlan {
  /** The passes of every hop, in grid places and pixels beside them. By line, then by hop. */
  hops: ReadonlyMap<string, readonly (readonly Pass[])[]>
  /** What a mark must cover, in pixels from the place of the station. */
  marks: ReadonlyMap<string, { middle: Point; width: number; height: number; lines: string[] }>
}

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
const less = (a: Point, b: Point) => a[0] - b[0] || a[1] - b[1]
const keyOf = (a: Point, b: Point) => (less(a, b) < 0 ? `${a}|${b}` : `${b}|${a}`)
const headingOf = ({ from, to }: Pick<Step, 'from' | 'to'>): Point => {
  const [x, y] = [to[0] - from[0], to[1] - from[1]]
  const far = Math.hypot(x, y) || 1
  return [x / far, y / far]
}
/** To the left of someone who goes that way, on a page where y counts downwards. */
const leftOf = ([x, y]: Point): Point => [y, 0 - x]
/** How far one turns to the left, from -π to π. */
const turnOf = ([ax, ay]: Point, [bx, by]: Point) =>
  Math.atan2(ay * bx - ax * by, ax * bx + ay * by)

/** The places from one station to another: a part at 45 degrees and a straight part. */
export function walk(from: Point, to: Point, diagonalFirst: boolean): Point[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)]
  const both = Math.min(Math.abs(dx), Math.abs(dy))
  const alone = Math.max(Math.abs(dx), Math.abs(dy)) - both
  const straight: Point = Math.abs(dx) > Math.abs(dy) ? [sx, 0] : [0, sy]
  const places: Point[] = [from]
  const go = ([x, y]: Point, times: number) => {
    for (let i = 0; i < times; i++) {
      const [px, py] = places.at(-1) ?? from
      places.push([px + x, py + y])
    }
  }
  if (diagonalFirst) go([sx, sy], both)
  go(straight, alone)
  if (!diagonalFirst) go([sx, sy], both)
  return places
}

/**
 * Chooses where every hop bends, so that lines go on as straight as they can and pass no station
 * that they do not stop at. Lines between the same two stations get the same way.
 */
function chooseWays(places: ReadonlyMap<string, Point>, tracks: readonly Track[]) {
  const ways = new Map<string, Point[]>()
  const taken = new Set([...places.values()].map(String))
  const wayKey = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a])
  const placeOf = (id: string) => places.get(id) ?? ([0, 0] as Point)
  /** From `a` to `b`, when that is known already. */
  const wayOf = (a: string | undefined, b: string | undefined): Point[] | null => {
    if (a === undefined || b === undefined) return null
    const way = ways.get(wayKey(a, b))
    return way ? (a < b ? way : way.toReversed()) : null
  }
  const bent = new Map<string, { from: string; to: string }>()
  const around = new Map<string, { track: Track; hop: number }[]>()
  for (const track of tracks) {
    for (const [hop, to] of track.stops.slice(1).entries()) {
      const from = track.stops[hop] ?? to
      const key = wayKey(from, to)
      around.set(key, [...(around.get(key) ?? []), { track, hop }])
      if (ways.has(key) || bent.has(key)) continue
      const [a, b] = from < to ? [from, to] : [to, from]
      const [[ax, ay], [bx, by]] = [placeOf(a), placeOf(b)]
      const [wide, high] = [Math.abs(ax - bx), Math.abs(ay - by)]
      if (wide === 0 || high === 0 || wide === high) ways.set(key, walk([ax, ay], [bx, by], true))
      else bent.set(key, { from: a, to: b })
    }
  }
  for (const [key, { from, to }] of bent) {
    const costOf = (way: Point[]) => {
      let cost = 10 * way.slice(1, -1).filter((place) => taken.has(String(place))).length
      for (const { track, hop } of around.get(key) ?? []) {
        const { stops } = track
        const mine = stops[hop] === from ? way : way.toReversed()
        const before = wayOf(stops[hop - 1], stops[hop])
        const after = wayOf(stops[hop + 1], stops[hop + 2])
        const heading = (points: Point[] | null, at: number): Point | null => {
          const [a, b] = [points?.at(at), points?.at(at + 1)]
          return a && b ? headingOf({ from: a, to: b }) : null
        }
        const [first, last] = [heading(mine, 0), heading(mine, -2)]
        const [comes, goes] = [heading(before, -2), heading(after, 0)]
        if (first && comes) cost += Math.abs(turnOf(comes, first))
        if (last && goes) cost += Math.abs(turnOf(last, goes))
      }
      return cost
    }
    const [one, other] = [true, false].map((first) => walk(placeOf(from), placeOf(to), first))
    if (one && other) ways.set(key, costOf(one) <= costOf(other) ? one : other)
  }
  return wayOf
}

/** 1 when line a is to the left of line b on a shared part, seen in the direction that a goes. */
function sideOf(a: readonly Step[], i: number, b: readonly Step[], j: number): number {
  const together = keyOf((a[i] as Step).from, (a[i] as Step).to)
  const along = b[j] && same(b[j].from, (a[i] as Step).from) ? 1 : -1
  if (keyOf((b[j] as Step).from, (b[j] as Step).to) !== together) return 0
  /** Goes on until the two part, and says who turns off to the left. */
  const look = (way: 1 | -1) => {
    let [p, q] = [i, j]
    for (;;) {
      const [now, nextA, nextB] = [a[p], a[p + way], b[q + way * along]]
      if (!now || !nextA || !nextB) return 0
      if (keyOf(nextA.from, nextA.to) !== keyOf(nextB.from, nextB.to)) {
        const facing = (step: Step, turned: boolean) => {
          const [x, y] = headingOf(step)
          return (turned ? [-x, -y] : [x, y]) as Point
        }
        const heading = facing(now, way < 0)
        const turnA = turnOf(heading, facing(nextA, way < 0))
        const turnB = turnOf(heading, facing(nextB, way * along < 0))
        // Seen backwards, left is right.
        return way * Math.sign(turnA - turnB)
      }
      p += way
      q += way * along
    }
  }
  return look(1) || look(-1)
}

/** How far to the left of the middle a line runs on each of its steps, in its own direction. */
function chooseLanes(all: ReadonlyMap<string, Step[]>): Map<string, number[]> {
  const shared = new Map<string, { line: string; at: number }[]>()
  for (const [line, steps] of all)
    for (const [at, { from, to }] of steps.entries()) {
      const key = keyOf(from, to)
      const here = shared.get(key) ?? []
      shared.set(key, here)
      // A line that comes back the same way needs no second lane.
      if (!here.some((one) => one.line === line)) here.push({ line, at })
    }
  const lanes = new Map<string, number[]>()
  for (const [line, steps] of all) {
    const forward = ({ from, to }: Step) => less(from, to) < 0
    lanes.set(
      line,
      steps.map((step) => {
        const here = shared.get(keyOf(step.from, step.to)) ?? []
        if (here.length < 2) return 0
        const places = here.map((one, i) => {
          let before = 0
          for (const [k, other] of here.entries()) {
            if (i === k) continue
            // Asked in the same order for both, so that the answers fit together.
            const [a, b] = i < k ? [one, other] : [other, one]
            const [own, theirs] = [all.get(a.line) ?? [], all.get(b.line) ?? []]
            const side = sideOf(own, a.at, theirs, b.at) || 1
            const left = forward(own[a.at] as Step) ? side : -side
            if ((i < k ? left : -left) < 0) before++
          }
          return { line: one.line, before }
        })
        places.sort((a, b) => a.before - b.before)
        const place = places.findIndex((one) => one.line === line)
        const left = ((here.length - 1) / 2 - place) * APART
        return forward(step) ? left : 0 - left
      }),
    )
  }
  return lanes
}

/** The point that lies on both of two lines which run beside their places, when it is near. */
function corner(a: Point, left: number, b: Point, other: number): Point | null {
  const [[ax, ay], [bx, by]] = [leftOf(a), leftOf(b)]
  const area = ax * by - ay * bx
  if (Math.abs(area) < 0.01) return null
  const x = (left * by - other * ay) / area
  const y = (ax * other - bx * left) / area
  return Math.hypot(x, y) > 2.5 * APART ? null : [x, y]
}

/** Finds the way of every line on the grid, and who runs on which side where they share a part. */
export function planMap(stations: readonly MetroStation[], tracks: readonly Track[]): MetroPlan {
  const places = new Map(stations.map(({ id, x, y }) => [id, [x, y] as Point]))
  const wayOf = chooseWays(places, tracks)
  const steps = new Map(
    tracks.map(({ line, stops }) => [
      line.id,
      stops.slice(1).flatMap((to, hop) => {
        const way = wayOf(stops[hop], to) ?? []
        return way.slice(1).map((place, i): Step => ({ from: way[i] ?? place, to: place, hop }))
      }),
    ]),
  )
  const lanes = chooseLanes(steps)

  const hops = new Map<string, Pass[][]>()
  const points = new Map<string, { all: Point[]; lines: string[] }>()
  for (const { line, stops } of tracks) {
    const own = steps.get(line.id) ?? []
    const lane = lanes.get(line.id) ?? []
    const list: Pass[][] = stops.slice(1).map(() => [])
    const beside = (i: number): Point => {
      const [x, y] = leftOf(headingOf(own[i] as Step))
      return [x * (lane[i] ?? 0), y * (lane[i] ?? 0)]
    }
    for (let i = 0; i <= own.length; i++) {
      const [before, after] = [own[i - 1], own[i]]
      const at = after?.from ?? before?.to
      if (!at) continue
      const [comes, goes] = [before && beside(i - 1), after && beside(i)]
      const meet =
        before && after
          ? corner(headingOf(before), lane[i - 1] ?? 0, headingOf(after), lane[i] ?? 0)
          : null
      const pass: Pass = {
        at,
        before: meet ?? comes ?? goes ?? [0, 0],
        after: meet ?? goes ?? comes ?? [0, 0],
      }
      if (before) list[before.hop]?.push(pass)
      if (after && after.hop !== before?.hop) list[after.hop]?.push(pass)
      const ends = !before || !after || before.hop !== after.hop
      const id = !ends ? undefined : after ? stops[after.hop] : stops.at(-1)
      if (id === undefined) continue
      const known = points.get(id) ?? { all: [], lines: [] }
      points.set(id, known)
      known.all.push(pass.before, pass.after)
      if (!known.lines.includes(line.id)) known.lines.push(line.id)
    }
    hops.set(line.id, list)
  }

  const marks = new Map(
    stations.map(({ id }) => {
      const { all, lines } = points.get(id) ?? { all: [[0, 0] as Point], lines: [] }
      const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)]
      const [left, right] = [Math.min(...xs), Math.max(...xs)]
      const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
      const middle: Point = [(left + right) / 2, (top + bottom) / 2]
      return [id, { middle, width: right - left, height: bottom - top, lines }]
    }),
  )
  return { hops, marks }
}

/** The points of a hop in pixels, with round corners. */
export function drawHop(passes: readonly Pass[], unit: number): Point[] {
  const corners: Point[] = []
  const add = ([x, y]: Point, [dx, dy]: Point) => {
    const next: Point = [x * unit + dx, y * unit + dy]
    if (!same(corners.at(-1) ?? [Number.NaN, 0], next)) corners.push(next)
  }
  for (const [i, { at, before, after }] of passes.entries()) {
    if (i > 0) add(at, before)
    if (i < passes.length - 1) add(at, after)
  }
  const points: Point[] = []
  for (const [i, now] of corners.entries()) {
    const [last, next] = [corners[i - 1], corners[i + 1]]
    if (!last || !next) {
      points.push(now)
      continue
    }
    const near = ([x, y]: Point): Point => {
      const far = Math.hypot(x - now[0], y - now[1])
      const share = Math.min(0.5, ROUND / far)
      return [now[0] + (x - now[0]) * share, now[1] + (y - now[1]) * share]
    }
    const straight =
      Math.abs(turnOf(headingOf({ from: last, to: now }), headingOf({ from: now, to: next }))) <
      0.01
    if (!straight) points.push(...bend(near(last), now, near(next), 6))
  }
  return points
}

/** Leaves out the ends of a line that are under the marks of its stations. */
export function cutEnds(points: readonly Point[], first: Box, last: Box): Point[] {
  const cut = (list: readonly Point[], box: Box): Point[] => {
    const inside = ([x, y]: Point) => x > box.left && x < box.right && y > box.top && y < box.bottom
    const at = list.findIndex((point) => !inside(point))
    const [out, before] = [list[at], list[at - 1]]
    if (!out || !before) return [...list]
    // Halves the piece until it is known to less than a pixel where it comes out.
    let [near, far] = [before, out]
    for (let i = 0; i < 10; i++) {
      const middle: Point = [(near[0] + far[0]) / 2, (near[1] + far[1]) / 2]
      if (inside(middle)) near = middle
      else far = middle
    }
    return [far, ...list.slice(at)]
  }
  return cut(cut(points, first).reverse(), last).reverse()
}
