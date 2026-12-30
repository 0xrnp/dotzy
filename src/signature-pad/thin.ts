import type { DrawnSignature, SignaturePoint } from './signature'

/** How far the line may move when points are left out, in pixels. */
const OFF = 0.3
/** A point much further than this from the line between its neighbours is a corner, and stays. */
const CORNER = 2
const NEAR = 0.5
/** So many points of a stroke are thinned at a time, so a long one costs no more at its end. */
const CHUNK = 256
/** More than ten times what a long name needs, and about 25 kB as JSON. */
export const MOST = 2000
/** A change of pressure counts like a move of this many pixels. */
const PRESS = 3

type Points = readonly SignaturePoint[]

const tenth = (n: number) => Math.round(n * 10) / 10

/** The square of how far `p` is from the line between `a` and `b`. */
function distance(p: SignaturePoint, a: SignaturePoint, b: SignaturePoint) {
  const press = a[2] ?? 0
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], ((b[2] ?? 0) - press) * PRESS]
  const [u, v, w] = [p[0] - a[0], p[1] - a[1], ((p[2] ?? 0) - press) * PRESS]
  const long = x * x + y * y + z * z
  const at = long === 0 ? 0 : Math.min(1, Math.max(0, (u * x + v * y + w * z) / long))
  return (u - at * x) ** 2 + (v - at * y) ** 2 + (w - at * z) ** 2
}

/** Takes the small steps out of a line, because a mouse tells whole pixels only. */
function steady(points: Points): SignaturePoint[] {
  return points.map((point, i) => {
    const [a, c] = [points[i - 1], points[i + 1]]
    if (!a || !c) return point
    const [x, y, ...pressure] = point
    const move = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y] as const
    const share = 0.5 / (1 + (Math.hypot(...move) / CORNER) ** 2)
    return [tenth(x + move[0] * share), tenth(y + move[1] * share), ...pressure]
  })
}

/** Leaves out every point that the line passes near enough without it (Ramer, Douglas, Peucker). */
export function thin(points: Points, off = OFF): SignaturePoint[] {
  const kept = new Set([0, points.length - 1])
  const parts: [number, number][] = [[0, points.length - 1]]
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [from, to] = part
    const [a, b] = [points[from], points[to]]
    if (!a || !b) continue
    let furthest = 0
    let at = 0
    for (let i = from + 1; i < to; i++) {
      const away = distance(points[i] ?? a, a, b)
      if (away > furthest) [furthest, at] = [away, i]
    }
    if (furthest <= off * off) continue
    kept.add(at)
    parts.push([from, at], [at, to])
  }
  return points.filter((_, i) => kept.has(i))
}

const count = (strokes: readonly Points[]) => strokes.reduce((sum, { length }) => sum + length, 0)

/**
 * With too many points, all of it is drawn more roughly, and no stroke is left out. It ends at half
 * of what there can be, so that it is not done again for the next few points.
 */
export function limit(strokes: readonly Points[]): readonly Points[] {
  if (count(strokes) <= MOST) return strokes
  let now = strokes
  for (let off = OFF * 2; off < 24 && count(now) > MOST / 2; off *= 2) {
    now = now.map((stroke) => thin(stroke, off))
  }
  // A scribble all over the pad has no point too many. Then every second one goes.
  while (count(now) > MOST && now.some(({ length }) => length > 2)) {
    now = now.map((stroke) => stroke.filter((_, i) => i % 2 === 0 || i === stroke.length - 1))
  }
  return now
}

/** A stroke while it is drawn. */
export class Stroke {
  points: SignaturePoint[] = []
  #thinned = 0

  add(x: number, y: number, pressure?: number): void {
    const last = this.points.at(-1)
    if (last && Math.hypot(x - last[0], y - last[1]) < NEAR) return
    const at = [tenth(x), tenth(y)] as const
    this.points.push(pressure === undefined ? at : [...at, tenth(pressure)])
    if (this.points.length - this.#thinned >= CHUNK) this.settle()
  }

  settle(): void {
    // From the last point that is thinned already, so that the line goes on from there.
    const rest = this.points.splice(Math.max(0, this.#thinned - 1))
    this.points.push(...thin(steady(steady(rest))))
    if (this.points.length > MOST) this.points = [...(limit([this.points])[0] ?? [])]
    this.#thinned = this.points.length
  }
}

/** The same drawing in the middle of a pad of another shape, to go on with it there. */
export function reframe(drawn: DrawnSignature, ratio: number): DrawnSignature {
  const { width, height, strokes } = drawn
  if (Math.abs(width / height / ratio - 1) < 0.01) return drawn
  const wide = tenth(Math.max(width, height * ratio))
  const high = tenth(Math.max(height, width / ratio))
  const [x, y] = [(wide - width) / 2, (high - height) / 2]
  const moved = strokes.map((stroke) =>
    stroke.map(([a, b, ...pressure]): SignaturePoint => [tenth(a + x), tenth(b + y), ...pressure]),
  )
  return { kind: 'drawn', width: wide, height: high, strokes: moved }
}
