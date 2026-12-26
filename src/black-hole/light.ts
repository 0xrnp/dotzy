/** Lengths are in radii of the black hole, which is where light can no longer leave. */
export const CAMERA = 24
/** The edge of its shadow. Light bends, so that is wider than the hole itself. */
export const SHADOW = 2.614

const WHOLE = Math.PI * 2
const WIDEST = 34
const RAYS = 640
const ANGLES = 144
const FINE = 5
/** The nearest that something can be asked for is 2 radii away. */
const NEAREST = 0.5
const DEPTHS = 112

/** Follows a ray for a small angle around the hole (Runge-Kutta). `u` is 1 / distance. */
function follow(ray: { u: number; du: number }, by: number): void {
  // Without the 1.5 u² this is a straight line. That term is Einstein's.
  const pull = (u: number) => 1.5 * u * u - u
  const { u, du } = ray
  const a = pull(u)
  const b = pull(u + (du * by) / 2)
  const c = pull(u + ((du + (a * by) / 2) * by) / 2)
  const d = pull(u + (du + (b * by) / 2) * by)
  ray.u = u + by * (du + (by * (a + b + c)) / 6)
  ray.du = du + (by * (a + 2 * b + 2 * c + d)) / 6
}

let table: Float32Array | undefined

/** For each angle around the hole and each distance from it: how far out light from there is seen. */
function trace(): Float32Array {
  const paths = new Float32Array(RAYS * ANGLES)
  const starts = new Float32Array(RAYS)
  for (let i = 0; i < RAYS; i++) {
    // Squared, so that more of the rays pass close to the hole.
    const start = WIDEST * ((i + 0.5) / RAYS) ** 2
    starts[i] = start
    const ray = { u: 1 / CAMERA, du: 1 / start }
    for (let k = 0; k < ANGLES; k++) {
      paths[i * ANGLES + k] = ray.u
      for (let n = 0; n < FINE && ray.u > 0 && ray.u < 1; n++)
        follow(ray, WHOLE / (ANGLES - 1) / FINE)
      ray.u = Math.min(1, Math.max(0, ray.u))
    }
  }
  const made = new Float32Array(ANGLES * DEPTHS)
  for (let k = 0; k < ANGLES; k++) {
    // A ray that starts further out is further from the hole at every angle, so one walk is enough.
    let i = RAYS - 1
    for (let n = 0; n < DEPTHS; n++) {
      const u = (n / (DEPTHS - 1)) * NEAREST
      while (i >= 0 && (paths[i * ANGLES + k] ?? 0) < u) i--
      const [inner, outer] = [paths[i * ANGLES + k] ?? 1, paths[(i + 1) * ANGLES + k] ?? 0]
      const [from, to] = [starts[i] ?? 0, starts[i + 1] ?? WIDEST]
      made[k * DEPTHS + n] = from + ((to - from) * (inner - u)) / Math.max(1e-6, inner - outer)
    }
  }
  return made
}

/**
 * How far from the middle something is seen that is `1 / u` away, at an angle around the hole from
 * the one who looks. An angle of more than half a turn is light that came around the other side.
 */
export function seenAt(angle: number, u: number): number {
  table ??= trace()
  const a = (Math.min(WHOLE, Math.max(0, angle)) / WHOLE) * (ANGLES - 1)
  const d = (Math.min(NEAREST, Math.max(0, u)) / NEAREST) * (DEPTHS - 1)
  const [k, n] = [Math.min(ANGLES - 2, a | 0), Math.min(DEPTHS - 2, d | 0)]
  const [across, down] = [a - k, d - n]
  const at = k * DEPTHS + n
  const near = (table[at] ?? 0) * (1 - down) + (table[at + 1] ?? 0) * down
  const next = (table[at + DEPTHS] ?? 0) * (1 - down) + (table[at + DEPTHS + 1] ?? 0) * down
  return near * (1 - across) + next * across
}
