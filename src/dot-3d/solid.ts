export type Dot3DShape = 'cube' | 'sphere' | 'torus' | 'knot'

/** Dots on the outside of a body that is 1 large, with the way each looks. Three numbers each. */
export interface Solid {
  at: Float32Array
  /** All 0 for a dot of a cloud, which has no outside. */
  out: Float32Array
  /** Between two dots, so that they are as large as the body can carry. */
  gap: number
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const MOST_POINTS = 6000

class Body {
  readonly #at: number[] = []
  readonly #out: number[] = []

  add(at: readonly number[], out: readonly number[]): void {
    this.#at.push(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0)
    this.#out.push(out[0] ?? 0, out[1] ?? 0, out[2] ?? 0)
  }

  done(gap: number): Solid {
    return { at: Float32Array.from(this.#at), out: Float32Array.from(this.#out), gap }
  }
}

function sphere(gap: number): Solid {
  const body = new Body()
  const count = Math.round((4 * Math.PI) / (gap * gap * 0.92))
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) * 2) / count
    const across = Math.sqrt(1 - y * y)
    const angle = i * GOLDEN
    const at = [across * Math.sin(angle), y, across * Math.cos(angle)]
    body.add(at, at)
  }
  return body.done(gap)
}

function cube(gap: number): Solid {
  const body = new Body()
  const half = 0.64
  const count = Math.max(3, Math.round((half * 2) / gap))
  const step = (half * 2) / count
  for (let face = 0; face < 6; face++) {
    const axis = face % 3
    const side = face < 3 ? 1 : -1
    // Dots stand half a step from an edge, so that two faces do not share a row.
    for (let i = 0; i < count; i++)
      for (let j = 0; j < count; j++) {
        const [u, v] = [(i + 0.5) * step - half, (j + 0.5) * step - half]
        const at = [0, 0, 0]
        const out = [0, 0, 0]
        at[axis] = side * half
        at[(axis + 1) % 3] = u
        at[(axis + 2) % 3] = v
        out[axis] = side
        body.add(at, out)
      }
  }
  return body.done(step)
}

function torus(gap: number): Solid {
  const body = new Body()
  const [large, small] = [0.68, 0.31]
  const rings = Math.round((2 * Math.PI * large) / gap)
  // Fewer dots on the inside, where there is less room: each row around has its own count.
  const rows = Math.round((2 * Math.PI * small) / (gap * 0.9))
  for (let row = 0; row < rows; row++) {
    const b = (row / rows) * 2 * Math.PI
    const far = large + small * Math.cos(b)
    const count = Math.max(6, Math.round((rings * far) / large))
    for (let i = 0; i < count; i++) {
      const a = ((i + (row % 2) / 2) / count) * 2 * Math.PI
      const out = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]
      body.add([far * Math.cos(a), small * Math.sin(b), far * Math.sin(a)], out)
    }
  }
  return body.done(gap)
}

/** A tube that goes twice around one way, and three times around the other. */
function knot(gap: number): Solid {
  const body = new Body()
  const size = 0.285
  const thick = 0.135
  const place = (t: number) => [
    size * (Math.sin(t) + 2 * Math.sin(2 * t)),
    size * (Math.cos(t) - 2 * Math.cos(2 * t)),
    -size * 1.15 * Math.sin(3 * t),
  ]
  const fine = 1400
  const way: number[] = [0]
  for (let i = 1; i <= fine; i++) {
    const [a, b] = [place(((i - 1) / fine) * 2 * Math.PI), place((i / fine) * 2 * Math.PI)]
    way.push((way[i - 1] ?? 0) + Math.hypot(...a.map((n, k) => n - (b[k] ?? 0))))
  }
  const whole = way[fine] ?? 1
  // An even number, so that the last ring stands between the dots of the first.
  const rings = Math.round(whole / (gap * 0.9) / 2) * 2
  const around = Math.round((2 * Math.PI * thick) / gap)
  let up = [0, 0, 1]
  let near = 0
  const ringsAt: { at: number[]; up: number[]; side: number[] }[] = []
  for (let ring = 0; ring <= rings; ring++) {
    while (near < fine && (way[near] ?? 0) < (whole * ring) / rings) near++
    const t = (near / fine) * 2 * Math.PI
    const [a, b] = [place(t - 0.002), place(t + 0.002)]
    const along = unit(a.map((n, k) => (b[k] ?? 0) - n))
    // The frame is carried along the tube and never jumps, so the rows of dots do not either.
    const lean = dot(up, along)
    up = unit(up.map((n, k) => n - lean * (along[k] ?? 0)))
    ringsAt.push({ at: place(t), up, side: cross(along, up) })
  }
  // What the frame has turned when it is back at its beginning is spread over the whole way.
  const [first, last] = [ringsAt[0], ringsAt[rings]]
  const turned = first && last ? Math.atan2(dot(last.up, first.side), dot(last.up, first.up)) : 0
  for (let ring = 0; ring < rings; ring++) {
    const { at, up, side } = ringsAt[ring] ?? { at: [], up: [], side: [] }
    for (let i = 0; i < around; i++) {
      const a = ((i + (ring % 2) / 2) / around) * 2 * Math.PI - (turned * ring) / rings
      const out = up.map((n, k) => n * Math.cos(a) + (side[k] ?? 0) * Math.sin(a))
      body.add(
        at.map((n, k) => n + (out[k] ?? 0) * thick),
        out,
      )
    }
  }
  return body.done(gap)
}

const dot = (a: readonly number[], b: readonly number[]) =>
  (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)
const cross = (
  [a = 0, b = 0, c = 0]: readonly number[],
  [x = 0, y = 0, z = 0]: readonly number[],
) => [b * z - c * y, c * x - a * z, a * y - b * x]
const unit = (v: readonly number[]) => {
  const size = Math.hypot(...v) || 1
  return v.map((n) => n / size)
}

/** Points of the page, moved to the middle and made as large as the other bodies. */
function cloud(points: readonly unknown[]): Solid {
  const every = Math.max(1, points.length / MOST_POINTS)
  const known: [number, number, number][] = []
  for (let i = 0; i < points.length; i += every) {
    const point = points[Math.floor(i)]
    if (!Array.isArray(point)) continue
    const [x, y, z]: unknown[] = point
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))
      known.push([Number(x), Number(y), Number(z)])
  }
  const least = [0, 1, 2].map((k) => known.reduce((a, p) => Math.min(a, p[k] ?? 0), Infinity))
  const most = [0, 1, 2].map((k) => known.reduce((a, p) => Math.max(a, p[k] ?? 0), -Infinity))
  const middle = least.map((n, k) => (n + (most[k] ?? 0)) / 2)
  let far = 0
  for (const point of known)
    far = Math.max(far, Math.hypot(...point.map((n, k) => n - (middle[k] ?? 0))))
  const body = new Body()
  for (const point of known)
    body.add(
      point.map((n, k) => (n - (middle[k] ?? 0)) / (far || 1)),
      [0, 0, 0],
    )
  return body.done(Math.min(0.12, Math.max(0.02, (closeness(known) / (far || 1)) * 1.1)))
}

/** The usual way from a point to its nearest one, from some of them. */
function closeness(points: readonly (readonly number[])[]): number {
  const every = Math.max(1, Math.floor(points.length / 120))
  const found: number[] = []
  for (let i = 0; i < points.length; i += every) {
    const [x = 0, y = 0, z = 0] = points[i] ?? []
    let least = Infinity
    for (const [a = 0, b = 0, c = 0] of points) {
      const far = (a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2
      if (far > 0 && far < least) least = far
    }
    if (least < Infinity) found.push(Math.sqrt(least))
  }
  return found.sort((a, b) => a - b)[found.length >> 1] ?? 1
}

/** Dots of a body. `gap` is the way between two of them, in shares of its size. */
export function solidOf(shape: Dot3DShape | readonly unknown[], gap: number): Solid {
  if (typeof shape !== 'string') return ordered(cloud(shape))
  const make = { cube, sphere, torus, knot }
  return ordered((Object.hasOwn(make, shape) ? make[shape] : sphere)(gap))
}

/**
 * The same dots from the top to the foot, and around in each layer. Dots with the same number are
 * then at about the same side of two bodies, and one goes over into the other without a crowd.
 */
function ordered({ at, out, gap }: Solid): Solid {
  const count = at.length / 3
  const layers = Math.max(1, Math.round(Math.sqrt(count) / 2.4))
  const byHeight = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => (at[b * 3 + 1] ?? 0) - (at[a * 3 + 1] ?? 0),
  )
  const angle = (i: number) => Math.atan2(at[i * 3] ?? 0, at[i * 3 + 2] ?? 0)
  const each = Math.ceil(count / layers)
  const order: number[] = []
  for (let from = 0; from < count; from += each)
    order.push(...byHeight.slice(from, from + each).sort((a, b) => angle(a) - angle(b)))
  const pick = (from: Float32Array) =>
    Float32Array.from(
      { length: count * 3 },
      (_, i) => from[(order[(i / 3) | 0] ?? 0) * 3 + (i % 3)] ?? 0,
    )
  return { at: pick(at), out: pick(out), gap }
}
