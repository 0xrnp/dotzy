import { smooth } from '../engine/painters/shared'
import { grain, type Pen } from './pen'
import { between, chance, none, numbers, type Pattern, Pushes, type World, waveAt } from './world'

const ROOM = 1400
const MOST_USUAL = 400
/** Pixels outside of what is seen where stars turn up and leave. */
const EDGE = 24
/** How far from the pointer stars are joined to a figure, and how long its lines are at the most. */
const FIGURE = 210
const LINE = 130
const MOST_IN_FIGURE = 40
/** Seconds between two shooting stars, and how long one is seen. */
const EVERY = 9
const FLIGHT = 1.15

interface Shot {
  x: number
  y: number
  /** Where it goes, with a length of 1. */
  dx: number
  dy: number
  far: number
  age: number
}

/** Stars near and far, that drift, twinkle, and form a figure around the pointer. */
export class Stars implements Pattern {
  #x = none()
  #y = none()
  #depth = none()
  #glow = none()
  #px = none()
  #py = none()
  #pushes = new Pushes()
  #shots: Shot[] = []
  #waits = EVERY * 0.35
  #turns = 0
  #waves = 0

  usual(width: number, height: number): number {
    return Math.min(MOST_USUAL, Math.max(36, (width * height) / ROOM))
  }

  resize(count: number, world: World): void {
    this.#x = numbers(this.#x, count, (i) => chance(i, 21))
    this.#y = numbers(this.#y, count, (i) => chance(i, 22))
    // Many that are far away and few that are near.
    this.#depth = numbers(this.#depth, count, (i) => chance(i, 23) ** 3.4)
    this.#glow = numbers(this.#glow, count, () => 0)
    this.#px = new Float32Array(count)
    this.#py = new Float32Array(count)
    this.#pushes.resize(count)
    this.step(world, 0, 0)
  }

  step(world: World, drift: number, dt: number): boolean {
    const { width, height, pointer, waves } = world
    let answers = false
    for (let i = 0; i < this.#x.length; i++) {
      const depth = this.#depth[i] ?? 0
      const pace = between(1.6, 13, depth) * drift
      const x = (this.#x[i] ?? 0) - (pace * 0.94) / width
      const y = (this.#y[i] ?? 0) + (pace * 0.34) / height
      this.#x[i] = x - Math.floor(x)
      this.#y[i] = y - Math.floor(y)
      // What is near moves away from the pointer more than what is far, as from a window.
      const lean = between(0.004, 0.055, depth) * pointer.on * 26
      const px = (this.#x[i] ?? 0) * (width + 2 * EDGE) - EDGE + (this.#pushes.x[i] ?? 0)
      const py = (this.#y[i] ?? 0) * (height + 2 * EDGE) - EDGE + (this.#pushes.y[i] ?? 0)
      this.#px[i] = px
      this.#py[i] = py
      const moved = this.#pushes.step(
        i,
        (width / 2 - pointer.x) * lean,
        (height / 2 - pointer.y) * lean,
        dt,
      )
      const lift = waves.length > 0 ? waveAt(waves, px, py) : 0
      const glow = Math.max((this.#glow[i] ?? 0) * Math.exp(-dt * 1.9), lift)
      this.#glow[i] = glow < 0.01 ? 0 : glow
      if (moved || glow >= 0.01) answers = true
    }
    this.#shoot(world, drift, dt)
    return answers || this.#shots.length > 0
  }

  #shoot({ width, height, waves }: World, drift: number, dt: number): void {
    for (const shot of this.#shots) shot.age += dt
    if (this.#shots.length > 0) this.#shots = this.#shots.filter(({ age }) => age < FLIGHT)
    const pressed = waves.at(-1)
    if (pressed && waves.length > this.#waves) this.#shots.push(this.#shot(pressed.x, pressed.y, 1))
    this.#waves = waves.length
    this.#waits -= drift
    if (this.#waits > 0) return
    this.#waits = EVERY * between(0.7, 1.5, chance(this.#turns, 31))
    const x = width * between(0.3, 1.05, chance(this.#turns, 32))
    this.#shots.push(this.#shot(x, height * between(-0.02, 0.4, chance(this.#turns, 33)), 0))
  }

  #shot(x: number, y: number, nearer: number): Shot {
    const angle = Math.PI - between(0.28, 0.62, chance(++this.#turns, 34))
    const far = between(300, 460, chance(this.#turns, 35)) * (nearer ? 0.8 : 1)
    return { x, y, dx: Math.cos(angle), dy: Math.sin(angle), far, age: 0 }
  }

  draw(world: World, pen: Pen): void {
    const { time, pointer } = world
    if (pointer.on > 0.01) this.#figure(world, pen)
    for (let i = 0; i < this.#x.length; i++) {
      const x = this.#px[i] ?? 0
      const y = this.#py[i] ?? 0
      const depth = this.#depth[i] ?? 0
      const glow = this.#glow[i] ?? 0
      const wave = Math.sin(time * between(0.5, 1.5, chance(i, 24)) + i * 2.4)
      const twinkle = depth > 0.12 ? Math.max(0, wave) ** 6 : 0
      const up = Math.max(twinkle * 0.8, glow)
      const strength = between(0.3, 0.86, Math.sqrt(depth)) * (0.86 + 0.14 * wave) + up * 0.4
      const size = between(1.15, 4, depth) + up * 0.9
      pen.dot(x, y, size, Math.min(1, strength), up > 0.5)
      // A bright one has rays, of dots as well.
      if (up < 0.06 || depth < 0.12) continue
      for (let ray = 1; ray <= (depth > 0.4 ? 3 : 2); ray++) {
        const far = size / 2 + ray * 2.9 - 0.6
        const faint = up * (0.85 - ray * 0.2)
        const wide = 1.75 - ray * 0.25
        pen.dot(x - far, y, wide, faint, true)
        pen.dot(x + far, y, wide, faint, true)
        pen.dot(x, y - far, wide, faint, true)
        pen.dot(x, y + far, wide, faint, true)
      }
    }
    for (const shot of this.#shots) this.#trail(shot, pen)
  }

  /**
   * Joins the brighter stars around the pointer, stronger the nearer they are to it. Two of them are
   * joined only if no third is nearer to both, so that it looks like a figure and not like a knot.
   */
  #figure({ pointer }: World, pen: Pen): void {
    const close: number[] = []
    for (let i = 0; i < this.#x.length && close.length < MOST_IN_FIGURE; i++)
      if ((this.#depth[i] ?? 0) > 0.03 && this.#far(i, pointer.x, pointer.y) < FIGURE) close.push(i)
    for (const a of close) {
      const x = this.#px[a] ?? 0
      const y = this.#py[a] ?? 0
      for (const b of close) {
        if (b <= a) continue
        const toX = this.#px[b] ?? 0
        const toY = this.#py[b] ?? 0
        const far = this.#far(a, toX, toY)
        if (far >= LINE || far < 14) continue
        let between = 2
        for (const c of close) {
          if (c === a || c === b) continue
          between = Math.min(between, Math.max(this.#far(c, x, y), this.#far(c, toX, toY)) / far)
        }
        const outside = Math.max(
          this.#far(a, pointer.x, pointer.y),
          this.#far(b, pointer.x, pointer.y),
        )
        // Each of these grows from nothing, so no line appears or leaves at once.
        const strength =
          smooth((between - 1) * 9) *
          smooth((1 - far / LINE) * 5) *
          smooth((1 - outside / FIGURE) * 2.2) *
          pointer.on
        if (strength < 0.02) continue
        for (let at = 8, k = a + b; at < far - 6; at += 4.4, k++)
          pen.dot(
            x + ((toX - x) / far) * at,
            y + ((toY - y) / far) * at,
            1.6,
            strength * 0.8 * grain(k),
            true,
          )
      }
    }
  }

  #far(i: number, x: number, y: number): number {
    const dx = (this.#px[i] ?? 0) - x
    const dy = (this.#py[i] ?? 0) - y
    return Math.sqrt(dx * dx + dy * dy)
  }

  #trail({ x, y, dx, dy, far, age }: Shot, pen: Pen): void {
    const share = age / FLIGHT
    const at = far * (1 - (1 - share) ** 2.2)
    const strength = smooth(share * 7) * smooth((1 - share) * 2.4)
    for (let i = 0; i < 40; i++) {
      const back = i * 4.1
      if (back > at) break
      const left = 1 - i / 40
      pen.dot(
        x + dx * (at - back),
        y + dy * (at - back),
        1 + 2 * left * left,
        strength * left ** 1.5,
        true,
      )
    }
  }
}
