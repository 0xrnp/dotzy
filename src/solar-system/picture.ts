import { ball, type Eye, type Vector } from '../dot-globe/sphere'
import { noise, smooth } from '../engine/painters/shared'
import type { Tone } from '../engine/wire'
import { gone, type Planet } from './system'

/** Draws dots. One writes on a canvas, the other one makes the picture for a page without scripts. */
export interface Pen {
  dot(x: number, y: number, size: number, strength: number, tone: Tone): void
  /** Takes away what is behind something round. */
  clear(x: number, y: number, radius: number): void
}

/** What the picture shows now. */
export interface View {
  eye: Eye
  /** Changes when the eye does, so that what was found out for it can be kept. */
  seen: string
  /** Pixels of the outermost orbit. */
  radius: number
  /** The middle of the system on the screen, and how much larger everything is than usual. */
  x: number
  y: number
  zoom: number
  time: number
  planets: readonly Planet[]
  /** With the belt between Mars and Jupiter. */
  belt: boolean
  /** How much the orbit of a planet is lit, from 0 to 1. */
  lit: (id: string) => number
  /** From 0 to 1, when the view is with one planet and the others step back. */
  alone: number
  chosen: string | null
  /** The colour of the light. */
  light: Tone
}

/** How strongly what is near is larger than what is far. */
const DEPTH = 3.4
/** Pixels between two dots of an orbit. */
const PACE = 5.4
/** All orbits together have no more dots than this, also when there are hundreds. */
const MOST_ON_ORBITS = 6000
/** How far the light behind a planet goes back along its orbit, in radians. */
const TAIL = 0.95

export interface Seen {
  /** Pixels from the middle of the system. */
  x: number
  y: number
  /** Towards the eye, in shares of the outermost orbit. */
  z: number
  /** How much larger it is than in the middle. */
  near: number
}

export function project(eye: Eye, at: Vector, size: number): Seen {
  const [x, y, z] = eye.see(at)
  const near = DEPTH / (DEPTH - z)
  return { x: x * near * size, y: -y * near * size, z, near }
}

/** How far the outermost orbit goes over and under the sun, in shares of its radius. */
export function extent(pitch: number): { over: number; under: number } {
  const [up, away] = [Math.sin(pitch), Math.cos(pitch)]
  return { over: (up * DEPTH) / (DEPTH + away), under: (up * DEPTH) / (DEPTH - away) }
}

const onOrbit = (orbit: number, angle: number): Vector => [
  Math.sin(angle) * orbit,
  0,
  Math.cos(angle) * orbit,
]

export const angleOf = ({ start, days }: Planet, time: number) => start + gone(days, time)
export const placeOf = (planet: Planet, time: number) =>
  onOrbit(planet.orbit, angleOf(planet, time))

/** Pixels of a planet, before it is nearer or further away. */
export const sizeOf = ({ size }: Planet, radius: number) => (2.6 + radius * 0.0172) * size
/** How far its moons and its rings go, in pixels, for a planet of `r` pixels. */
export const reachOf = ({ moons, rings }: Planet, r: number) =>
  Math.max(r, rings ? r * 1.9 : 0, moons > 0 ? moonAt(moons - 1, r, rings) : 0)
const moonAt = (i: number, r: number, rings: boolean) => r * ((rings ? 2.6 : 1.75) + i * 0.42) + 2.5
export const sunOf = (radius: number) => 5 + radius * 0.05

/** The dots of an orbit: where they are seen, how near they are, and their angle. Four numbers each. */
function dotsOf(orbit: number, eye: Eye, size: number, pace: number): Float32Array {
  const steps = 160
  const way = Array.from({ length: steps + 1 }, (_, i) =>
    project(eye, onOrbit(orbit, (i / steps) * 2 * Math.PI), size),
  )
  const lengths = way.map((here, i) => {
    const before = way[i - 1]
    return before ? Math.hypot(here.x - before.x, here.y - before.y) : 0
  })
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const count = Math.max(12, Math.round(total / pace))
  const out = new Float32Array(count * 4)
  let step = 1
  let passed = 0
  for (let i = 0; i < count; i++) {
    const wanted = (total * i) / count
    while (step < steps && passed + (lengths[step] ?? 0) < wanted) passed += lengths[step++] ?? 0
    const share = (wanted - passed) / (lengths[step] || 1)
    const [a, b] = [way[step - 1], way[step]]
    if (!a || !b) continue
    out[i * 4] = a.x + (b.x - a.x) * share
    out[i * 4 + 1] = a.y + (b.y - a.y) * share
    out[i * 4 + 2] = a.z + (b.z - a.z) * share
    out[i * 4 + 3] = ((step - 1 + share) / steps) * 2 * Math.PI
  }
  return out
}

/** Draws the system. Keeps what is the same in the next frame. */
export class Picture {
  #orbits = new Map<string, Float32Array>()
  #seen = ''
  #balls = new Map<number, Float32Array>()

  draw(view: View, pen: Pen): void {
    const { eye, radius, zoom, planets, time } = view
    const size = radius * zoom
    const key = `${view.seen} ${size.toFixed(2)} ${planets.map(({ orbit }) => orbit)}`
    if (key !== this.#seen) {
      this.#seen = key
      const length = planets.reduce((sum, { orbit }) => sum + orbit, 0) * size * 4.6
      const pace = Math.max(PACE * Math.sqrt(zoom), length / MOST_ON_ORBITS)
      this.#orbits = new Map(planets.map(({ id, orbit }) => [id, dotsOf(orbit, eye, size, pace)]))
    }
    const all = planets
      .map((planet) => ({ planet, at: project(eye, placeOf(planet, time), size) }))
      .sort((a, b) => a.at.z - b.at.z)
    const comet = cometAt(time)

    this.#orbitsOf(view, pen, false)
    if (view.belt) this.#beltOf(view, pen, false)
    if (comet && comet.head[2] < 0) this.#cometOf(view, comet, pen)
    for (const { planet, at } of all) if (at.z < 0) this.#planet(view, planet, at, pen)
    this.#sun(view, pen)
    this.#orbitsOf(view, pen, true)
    if (view.belt) this.#beltOf(view, pen, true)
    for (const { planet, at } of all) if (at.z >= 0) this.#planet(view, planet, at, pen)
    if (comet && comet.head[2] >= 0) this.#cometOf(view, comet, pen)
  }

  #orbitsOf(view: View, pen: Pen, front: boolean): void {
    const { x, y, planets, time, light, alone, chosen } = view
    for (const planet of planets) {
      const dots = this.#orbits.get(planet.id)
      if (!dots) continue
      const now = angleOf(planet, time)
      const lit = view.lit(planet.id)
      const quiet = planet.id === chosen ? 1 : 1 - alone * 0.55
      const tail = TAIL + lit * (2 * Math.PI - TAIL)
      for (let i = 0; i < dots.length; i += 4) {
        const z = dots[i + 2] ?? 0
        if (z >= 0 !== front) continue
        const turn = (now - (dots[i + 3] ?? 0)) / (2 * Math.PI)
        const behind = (turn - Math.floor(turn)) * 2 * Math.PI
        // What it has just passed is brighter, so that a still picture shows as well where it goes.
        const trail = behind < tail ? (1 - behind / tail) ** (1.6 - lit) : 0
        const near = 0.5 + 0.5 * Math.min(1, Math.max(-1, z / planet.orbit))
        const grain = 0.75 + 0.25 * noise(i * 0.93)
        pen.dot(
          x + (dots[i] ?? 0),
          y + (dots[i + 1] ?? 0),
          1.05 + 0.4 * near + trail * 0.45 + lit * 0.3,
          (0.17 + 0.17 * near + trail * 0.5 + lit * 0.2) * grain * quiet,
          lit > 0.02 && trail > 0.03 ? light : 'ink',
        )
      }
    }
  }

  /** The middle: a ball of dots, and more dots around it that get smaller the further away they are. */
  #sun(view: View, pen: Pen): void {
    const { x, y, radius, zoom, time, light, alone } = view
    const r = sunOf(radius) * zoom ** 0.6
    const gap = Math.max(3.2, r * 0.135)
    const quiet = 1 - alone * 0.4
    pen.clear(x, y, r + gap * 0.4)
    this.#disc(
      Math.round((4 * Math.PI * r * r) / gap ** 2),
      (dx, dy, dz, i) => {
        const breath = 0.5 + 0.5 * Math.sin(time * 1.3 + noise(i * 1.7) * 6.28)
        pen.dot(
          x + dx * r,
          y - dy * r,
          gap * Math.min(1, 0.3 + dz) * (0.74 + 0.16 * breath),
          (0.78 + 0.22 * breath) * quiet,
          light,
        )
      },
      time * 0.06,
    )
    for (let ring = 1; ring <= 6; ring++) {
      const far = r + ring * gap * 1.12
      const count = Math.round((2 * Math.PI * far) / (gap * 1.12))
      const fade = (1 - ring / 7) ** 1.5
      for (let i = 0; i < count; i++) {
        const angle = ((i + (ring % 2) / 2) / count) * 2 * Math.PI
        // Waves of light run outwards, and not the same on every side.
        const wave =
          0.5 + 0.5 * Math.sin(ring * 0.9 - time * 1.7 + 1.4 * Math.sin(angle * 3 + time * 0.23))
        pen.dot(
          x + Math.cos(angle) * far,
          y + Math.sin(angle) * far,
          gap * fade * (0.42 + 0.3 * wave),
          fade * (0.5 + 0.5 * wave) * quiet,
          light,
        )
      }
    }
  }

  /** The half of a ball that is seen. `count` dots are all around it. */
  #disc(
    count: number,
    dot: (x: number, y: number, z: number, i: number) => void,
    turned = 0,
  ): void {
    const wanted = Math.min(2400, Math.max(24, count))
    let dots = this.#balls.get(wanted)
    if (!dots) {
      // While the view glides every frame asks for another ball.
      if (this.#balls.size > 60) this.#balls.clear()
      dots = ball(wanted)
      this.#balls.set(wanted, dots)
    }
    const [sin, cos] = [Math.sin(turned), Math.cos(turned)]
    for (let i = 0; i < dots.length; i += 3) {
      const z = (dots[i + 2] ?? 0) * cos - (dots[i] ?? 0) * sin
      if (z > 0.02) dot((dots[i] ?? 0) * cos + (dots[i + 2] ?? 0) * sin, dots[i + 1] ?? 0, z, i / 3)
    }
  }

  #planet(view: View, planet: Planet, at: Seen, pen: Pen): void {
    const { eye, radius, zoom, time, alone, chosen } = view
    const quiet = planet.id === chosen ? 1 : 1 - alone * 0.5
    const x = view.x + at.x
    const y = view.y + at.y
    const usual = sizeOf(planet, radius) * at.near
    const r = usual * zoom
    const [sx, sy, sz] = eye.see(placeOf(planet, time))
    const far = Math.hypot(sx, sy, sz) || 1
    // A little of the light comes from where we are, or those in front would be dark balls. More of
    // it for the one that the view is with.
    const ours = 1.05 + (planet.id === chosen ? 0.9 * alone : 0)
    const lx = -sx / far - 0.12 * ours
    const ly = -sy / far + 0.42 * ours
    const lz = -sz / far + 0.9 * ours
    const bright = Math.hypot(lx, ly, lz) || 1
    const sun: Vector = [lx / bright, ly / bright, lz / bright]

    this.#moons(view, planet, at, r, pen, false, quiet)
    if (planet.rings) this.#ringsOf(view, x, y, r, pen, false, planet.color, quiet)
    pen.clear(x, y, r + 1.6)
    // As fine as it is large. While it comes nearer, a finer ball takes the place of the coarse one.
    const share = smooth((zoom - 1.25) / 1.1)
    const paint = (gap: number, strength: number) =>
      this.#disc(
        Math.round((4 * Math.PI * r * r) / gap ** 2),
        (dx, dy, dz, i) => {
          const light = Math.max(0, dx * sun[0] + dy * sun[1] + dz * sun[2])
          const lit = smooth(light * 1.35 - 0.04)
          const flat = Math.min(1, 0.28 + dz)
          pen.dot(
            x + dx * r,
            y - dy * r,
            gap * flat * (0.34 + 0.56 * lit),
            (0.24 + 0.72 * lit) * (0.85 + 0.15 * noise(i * 2.3)) * strength * quiet,
            planet.color,
          )
        },
        time * 0.2,
      )
    if (share < 1) paint(Math.max(1.9, usual * 0.25) * zoom, 1 - share)
    if (share > 0) paint(Math.max(2.6, r * 0.105), share)
    if (planet.rings) this.#ringsOf(view, x, y, r, pen, true, planet.color, quiet)
    this.#moons(view, planet, at, r, pen, true, quiet)
  }

  #ringsOf(
    { eye }: View,
    x: number,
    y: number,
    r: number,
    pen: Pen,
    front: boolean,
    tone: Tone,
    quiet: number,
  ): void {
    // They lean against the orbits, always to the same side.
    const across = eye.see([0.94, 0.33, 0])
    const along = eye.see([0, 0, 1])
    const gap = Math.max(2.3, r * 0.115)
    for (const [far, strength] of RINGS) {
      const count = Math.round((2 * Math.PI * far * r) / gap)
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * 2 * Math.PI
        const [sin, cos] = [Math.sin(angle) * far * r, Math.cos(angle) * far * r]
        const z = across[2] * cos + along[2] * sin
        if (z >= 0 !== front) continue
        // Where the ring turns its dots are seen close together, so they are smaller there.
        const room =
          Math.hypot(along[0] * cos - across[0] * sin, along[1] * cos - across[1] * sin) / (far * r)
        pen.dot(
          x + across[0] * cos + along[0] * sin,
          y - across[1] * cos - along[1] * sin,
          gap * Math.min(0.56, 0.16 + 0.62 * room),
          strength * (front ? 1 : 0.62) * quiet,
          tone,
        )
      }
    }
  }

  #moons(
    { eye, time, x, y }: View,
    { moons, rings }: Planet,
    at: Seen,
    r: number,
    pen: Pen,
    front: boolean,
    quiet: number,
  ): void {
    const across = eye.see([1, 0.12, 0])
    const along = eye.see([0, 0, 1])
    for (let i = 0; i < moons; i++) {
      const far = moonAt(i, r, rings)
      const angle = i * 2.4 + 0.8 + time * (0.95 / (1 + i * 0.55))
      const [sin, cos] = [Math.sin(angle) * far, Math.cos(angle) * far]
      if (across[2] * cos + along[2] * sin >= 0 !== front) continue
      const px = x + at.x + across[0] * cos + along[0] * sin
      const py = y + at.y - across[1] * cos - along[1] * sin
      const size = Math.max(2.2, r * (i % 2 ? 0.15 : 0.19))
      pen.clear(px, py, size / 2 + 1)
      pen.dot(px, py, size, 0.85 * quiet, 'ink')
    }
  }

  #beltOf(view: View, pen: Pen, front: boolean): void {
    const { eye, x, y, radius, zoom, planets, time, alone } = view
    const [inner, outer] = [planets[3], planets[4]]
    if (!inner || !outer) return
    const count = Math.min(420, Math.round(radius * 0.72))
    for (let i = 0; i < count; i++) {
      // More of them in the middle of the belt than at its edges.
      const wide = (noise(i * 1.31) + noise(i * 2.17)) / 2
      const orbit = inner.orbit + (outer.orbit - inner.orbit) * (0.26 + 0.42 * wide)
      const angle = i * 2.39996 + gone(1700, time)
      const at = project(
        eye,
        [Math.sin(angle) * orbit, (noise(i * 3.3) - 0.5) * 0.02, Math.cos(angle) * orbit],
        radius * zoom,
      )
      if (at.z >= 0 !== front) continue
      pen.dot(
        x + at.x,
        y + at.y,
        (0.8 + 1.1 * noise(i * 5.1)) * at.near * Math.min(1.6, zoom),
        (0.2 + 0.36 * noise(i * 7.7)) * (0.75 + 0.25 * at.near) * (1 - alone * 0.5),
        'ink',
      )
    }
  }

  #cometOf({ eye, x, y, radius, zoom, light, alone }: View, comet: Comet, pen: Pen): void {
    const size = radius * zoom
    const [hx, hy, hz] = comet.head
    const far = Math.hypot(hx, hy, hz) || 1
    const reach = 0.11 + 0.075 / far
    // The tail does not follow it: it always points away from the sun.
    for (let strand = -1; strand <= 1; strand++) {
      for (let i = 1; i < 22; i++) {
        const back = (i / 22) * reach * (strand === 0 ? 1 : 0.72)
        const side = strand * back * 0.13
        const at = project(
          eye,
          [
            hx + (hx / far) * back + (hz / far) * side,
            hy + (hy / far) * back,
            hz + (hz / far) * back - (hx / far) * side,
          ],
          size,
        )
        const left = 1 - i / 22
        pen.dot(
          x + at.x,
          y + at.y,
          (0.8 + 1.2 * left) * Math.min(1.8, zoom),
          left ** 1.4 * comet.strength * (strand === 0 ? 0.9 : 0.55) * (1 - alone * 0.5),
          light,
        )
      }
    }
    const head = project(eye, comet.head, size)
    pen.dot(x + head.x, y + head.y, 3.3 * Math.min(1.8, zoom), comet.strength, light)
  }
}

/** How far the rings are, in radii of their planet, and how strong. There is a gap in them. */
const RINGS = [
  [1.42, 0.42],
  [1.62, 0.7],
  [1.8, 0.78],
  [2.1, 0.6],
  [2.26, 0.4],
] as const

interface Comet {
  head: Vector
  strength: number
}

/** Seconds from one comet to the next, how long it is there, and how far in the first one is. */
const EVERY = 34
const STAYS = 15
const BEGUN = 4.6
/** The nearest that it comes to the sun, in shares of the outermost orbit. */
const NEAREST = 0.15

/** Where a comet is, if there is one. It comes from far away, swings around the sun and leaves. */
export function cometAt(time: number): Comet | null {
  const all = time + BEGUN
  const visit = Math.floor(all / EVERY)
  const share = (all - visit * EVERY) / STAYS
  if (share >= 1) return null
  // The time on a parabola from its angle, turned around: slow far out and fast near the sun.
  const m = (share * 2 - 1) * 4.4
  const w = Math.cbrt(1.5 * m + Math.sqrt(2.25 * m * m + 1))
  const t = w - 1 / w
  const far = NEAREST * (1 + t * t)
  const angle = 2 * Math.atan(t)
  // Each comes from another side.
  const side = visit * 2.4 + 2.1
  const [px, pz] = [Math.cos(angle) * far, Math.sin(angle) * far]
  const lean = 0.34
  return {
    head: [
      px * Math.cos(side) - pz * Math.sin(side),
      pz * lean * (visit % 2 ? -1 : 1),
      px * Math.sin(side) + pz * Math.cos(side),
    ],
    strength: smooth(share * 6) * smooth((1 - share) * 6),
  }
}
