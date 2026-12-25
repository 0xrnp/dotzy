import { noise, smooth } from '../engine/painters/shared'
import { pair } from './pair'

/** A shape as dots. Places and radius are in CSS pixels, a colour is red, green and blue in one number. */
export interface Cloud {
  readonly x: Float32Array
  readonly y: Float32Array
  readonly radius: Float32Array
  readonly color: Uint32Array
}

export interface Spot {
  x: number
  y: number
}

/** How quickly a dot is drawn to its place, and how much of its swing is taken from it. */
const PULL = 7.6
const CALM_DOWN = 0.74
/** Seconds a dot takes to get under way. */
const LEAVE = 0.34
/** The age of a dot that is not on its way. */
const LONG_AGO = 9
/** The most it turns from the straight way, in radians. */
const TURN = 0.95
/** Pixels of the way over which it still turns. */
const TURNS_FROM = 140
/** How far the pointer pushes a dot aside. */
const PUSH = 30
const MOST_RINGS = 4
const RING = { speed: 820, width: 38, push: 5200 }
/** Speed at which a dot is as near or as far as it gets, in pixels a second. */
const FAST = 900

// What is known of a dot, one after another in one long array. A copy is then one call.
const X = 0
const Y = 1
const VX = 2
const VY = 3
/** The place it is drawn to now, and the one it leaves for when its wait is over. */
const HOME_X = 4
const HOME_Y = 5
const NEXT_X = 6
const NEXT_Y = 7
const RADIUS = 8
const TO_RADIUS = 9
const RED = 10
const TO_RED = 13
/** Seconds until it leaves. */
const WAIT = 16
/** Seconds since it left. */
const AGE = 17
/** From 0 to 1, and always the same for one dot. */
const SEED = 18
/** 1 for a dot that is too many. It is gone once it has reached the one it melts into. */
const MELTS = 19
/** Which dot of the shape it is, or is going to be. */
const TARGET = 20
const EACH = 21

/** Draws one dot. Called for every dot in every frame, so it gets numbers and no objects. */
export type DrawDot = (
  x: number,
  y: number,
  radius: number,
  strength: number,
  red: number,
  green: number,
  blue: number,
) => void

const redOf = (color: number) => color & 255
const greenOf = (color: number) => (color >> 8) & 255
const blueOf = (color: number) => (color >> 16) & 255

/** Thousands of dots on their way, without any drawing. */
export class Swarm {
  #dots = new Float32Array(0)
  #count = 0
  #pointer: Spot | null = null
  #rings: { x: number; y: number; age: number; end: number }[] = []
  /** Pixels around the pointer that answer to it. */
  reach = 90
  #resting = true
  #born = 0

  get length(): number {
    return this.#count
  }

  get resting(): boolean {
    return this.#resting
  }

  /** Every dot is in its place at once. */
  place(cloud: Cloud): void {
    this.#count = 0
    this.#room(cloud.x.length)
    for (let i = 0; i < cloud.x.length; i++) this.#add(cloud, i, 1)
    this.#rings = []
    this.#resting = this.#pointer === null
  }

  /** A new shape shows where it is, and the old one is gone. For visitors who want things calm. */
  fade(cloud: Cloud): void {
    this.#room(this.#count + cloud.x.length)
    const d = this.#dots
    for (let at = 0; at < this.#count * EACH; at += EACH) {
      d[at + TO_RADIUS] = 0
      d[at + MELTS] = 1
      d[at + WAIT] = 0
    }
    for (let i = 0; i < cloud.x.length; i++) this.#add(cloud, i, 0)
    this.#resting = false
  }

  /**
   * Sends the dots to another shape, from where they are and with the speed they have. They leave in
   * a wave from left to right that takes `wave` seconds.
   */
  fly(cloud: Cloud, wave: number): void {
    if (this.#count === 0 || cloud.x.length === 0) {
      this.fade(cloud)
      return
    }
    const old = this.#dots
    const x = new Float32Array(this.#count)
    const y = new Float32Array(this.#count)
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < this.#count; i++) {
      const [px, py] = [old[i * EACH + X] ?? 0, old[i * EACH + Y] ?? 0]
      x[i] = px
      y[i] = py
      left = Math.min(left, px)
      right = Math.max(right, px)
      top = Math.min(top, py)
      bottom = Math.max(bottom, py)
    }
    const { from, to } = pair({ x, y }, cloud)
    const across = right - left + (bottom - top) * 0.6 || 1
    const dots = new Float32Array(from.length * EACH)
    const split = new Uint8Array(this.#count)
    const taken = new Uint8Array(cloud.x.length)
    for (let i = 0; i < from.length; i++) {
      const at = i * EACH
      const [source, target] = [from[i] ?? 0, to[i] ?? 0]
      dots.set(old.subarray(source * EACH, (source + 1) * EACH), at)
      // One dot that becomes two: the second has a way of its own, so they part.
      if (split[source] === 1) dots[at + SEED] = noise(this.#born++ * 1.7)
      split[source] = 1
      dots[at + MELTS] = taken[target] ?? 0
      taken[target] = 1
      dots[at + NEXT_X] = cloud.x[target] ?? 0
      dots[at + NEXT_Y] = cloud.y[target] ?? 0
      this.#look(dots, at, cloud, target)
      const along = ((x[source] ?? 0) - left + ((y[source] ?? 0) - top) * 0.6) / across
      // Never 0, because it leaves at the end of its wait.
      dots[at + WAIT] = 1e-6 + along * wave + (dots[at + SEED] ?? 0) * wave * 0.22
    }
    this.#dots = dots
    this.#count = from.length
    this.#resting = false
  }

  /** The dots stay where they are and get other colours, for a page that changes its theme. */
  recolor(cloud: Cloud): void {
    const d = this.#dots
    for (let at = 0; at < this.#count * EACH; at += EACH) {
      const target = d[at + TARGET] ?? 0
      // One that fades out has no place in this shape, and leaves in its old colour.
      if (d[at + TO_RADIUS] === 0 || target >= cloud.x.length) continue
      this.#look(d, at, cloud, target)
      d.copyWithin(at + RED, at + TO_RED, at + TO_RED + 3)
    }
  }

  point(at: Spot | null): void {
    this.#pointer = at
    this.#resting = false
  }

  /** Sends a ring outwards that reaches everything within `far` pixels. */
  ring({ x, y }: Spot, far: number): void {
    const end = (far + RING.width) / RING.speed
    this.#rings = [...this.#rings.slice(1 - MOST_RINGS), { x, y, age: 0, end }]
    this.#resting = false
  }

  /** Puts every dot where it is going. */
  settle(): void {
    this.#rings = []
    for (let i = this.#count - 1; i >= 0; i--) this.#arrive(i)
    this.#resting = true
  }

  /** Advances by `dt` seconds. Returns true while more frames are needed. */
  step(dt: number): boolean {
    if (this.#resting) return false
    const steps = Math.max(1, Math.ceil(dt * 61))
    for (let i = 0; i < steps; i++) this.#move(dt / steps)
    return !this.#resting
  }

  draw(dot: DrawDot): void {
    const d = this.#dots
    for (let at = 0; at < this.#count * EACH; at += EACH) {
      const x = d[at + X] ?? 0
      const y = d[at + Y] ?? 0
      const vx = d[at + VX] ?? 0
      const vy = d[at + VY] ?? 0
      const seed = d[at + SEED] ?? 0
      const red = d[at + RED] ?? 0
      const green = d[at + RED + 1] ?? 0
      const blue = d[at + RED + 2] ?? 0
      const speed = smooth(Math.hypot(vx, vy) / FAST)
      let size = 1 + speed * (seed * 1.1 - 0.5)
      for (const ring of this.#rings)
        size += 0.5 * this.#front(ring, Math.hypot(x - ring.x, y - ring.y))
      const radius = (d[at + RADIUS] ?? 0) * size
      // Dots are a little uneven, as they are in a wire.
      const strength = 1 - 0.2 * ((seed * 7.3) % 1)
      // A fast one has a tail, like what runs along a wire.
      for (let tail = 2; tail > 0 && speed > 0.05; tail--) {
        const behind = tail * 0.011
        const dim = speed * (0.42 - tail * 0.13) * strength
        dot(x - vx * behind, y - vy * behind, radius * (1 - tail * 0.2), dim, red, green, blue)
      }
      dot(x, y, radius, strength, red, green, blue)
    }
  }

  #room(length: number): void {
    if (this.#dots.length >= length * EACH) return
    const more = new Float32Array(length * EACH)
    more.set(this.#dots.subarray(0, this.#count * EACH))
    this.#dots = more
  }

  #look(d: Float32Array, at: number, { radius, color }: Cloud, i: number): void {
    const paint = color[i] ?? 0
    d[at + TARGET] = i
    d[at + TO_RADIUS] = radius[i] ?? 0
    d[at + TO_RED] = redOf(paint)
    d[at + TO_RED + 1] = greenOf(paint)
    d[at + TO_RED + 2] = blueOf(paint)
  }

  /** A new dot in its place, `grown` from nothing to its whole size. */
  #add(cloud: Cloud, i: number, grown: number): void {
    const d = this.#dots
    const at = this.#count++ * EACH
    d.fill(0, at, at + EACH)
    d[at + X] = d[at + HOME_X] = d[at + NEXT_X] = cloud.x[i] ?? 0
    d[at + Y] = d[at + HOME_Y] = d[at + NEXT_Y] = cloud.y[i] ?? 0
    d[at + RADIUS] = (cloud.radius[i] ?? 0) * grown
    d[at + AGE] = LONG_AGO
    d[at + SEED] = noise(this.#born++ * 1.7)
    this.#look(d, at, cloud, i)
    d.copyWithin(at + RED, at + TO_RED, at + TO_RED + 3)
  }

  #arrive(i: number): void {
    const d = this.#dots
    const at = i * EACH
    if (d[at + MELTS] === 1) {
      this.#remove(i)
      return
    }
    d[at + X] = d[at + HOME_X] = d[at + NEXT_X] ?? 0
    d[at + Y] = d[at + HOME_Y] = d[at + NEXT_Y] ?? 0
    d[at + VX] = d[at + VY] = d[at + WAIT] = 0
    d[at + RADIUS] = d[at + TO_RADIUS] ?? 0
    d.copyWithin(at + RED, at + TO_RED, at + TO_RED + 3)
  }

  /** The last one takes its place. */
  #remove(i: number): void {
    const last = --this.#count * EACH
    this.#dots.copyWithin(i * EACH, last, last + EACH)
  }

  /** How much of a ring is at a distance from its middle, from 0 to 1. */
  #front({ age, end }: { age: number; end: number }, far: number): number {
    const off = Math.abs(far - age * RING.speed) / RING.width
    return off >= 1 ? 0 : (1 - off) * (1 - off) * (1 + 2 * off) * (1 - (0.6 * age) / end)
  }

  #move(dt: number): void {
    const d = this.#dots
    const pointer = this.#pointer
    const { reach } = this
    const pull = PULL * PULL
    const drag = 2 * CALM_DOWN * PULL
    const fresh = 1 - Math.exp(-dt * 6)
    let quiet = this.#rings.length === 0

    for (let i = this.#count - 1; i >= 0; i--) {
      const at = i * EACH
      const wait = d[at + WAIT] ?? 0
      if (wait > 0) {
        d[at + WAIT] = wait - dt
        quiet = false
        if (wait <= dt) {
          d[at + WAIT] = 0
          d[at + AGE] = 0
          d[at + HOME_X] = d[at + NEXT_X] ?? 0
          d[at + HOME_Y] = d[at + NEXT_Y] ?? 0
        }
      } else {
        for (let part = 0; part < 3; part++) {
          const now = d[at + RED + part] ?? 0
          d[at + RED + part] = now + ((d[at + TO_RED + part] ?? 0) - now) * fresh
        }
        const radius = d[at + RADIUS] ?? 0
        d[at + RADIUS] = radius + ((d[at + TO_RADIUS] ?? 0) - radius) * fresh
      }
      const age = (d[at + AGE] ?? 0) + dt
      d[at + AGE] = age
      const x = d[at + X] ?? 0
      const y = d[at + Y] ?? 0
      let vx = d[at + VX] ?? 0
      let vy = d[at + VY] ?? 0
      const dx = (d[at + HOME_X] ?? 0) - x
      const dy = (d[at + HOME_Y] ?? 0) - y
      const far = Math.hypot(dx, dy)
      const away = smooth(age / LEAVE)
      // Neighbours turn alike, so they fly in streams and not in a cloud.
      const seed = d[at + SEED] ?? 0
      const stream = Math.sin(y * 0.013 + x * 0.004) + (seed - 0.5) * 0.7
      // Only on the way. Held away from its place by the pointer, a dot would go round it for ever.
      const flies = 1 - smooth((age - 0.7) / 0.6)
      const turn = TURN * stream * flies * Math.min(1, far / TURNS_FROM)
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      let ax = (dx * cos - dy * sin) * pull * away
      let ay = (dx * sin + dy * cos) * pull * away
      if (pointer) {
        // Never exactly 0, or a dot right under the pointer would not know where to go.
        const px = x - pointer.x + (seed - 0.5) * 0.1
        const py = y - pointer.y + 0.01
        const near = Math.hypot(px, py)
        if (near < reach) {
          const force = ((1 - near / reach) ** 2 * PUSH * pull) / (near || 1)
          ax += px * force
          ay += py * force
        }
      }
      for (const ring of this.#rings) {
        const rx = x - ring.x
        const ry = y - ring.y
        const out = Math.hypot(rx, ry)
        const force = (this.#front(ring, out) * RING.push) / (out || 1)
        ax += rx * force
        ay += ry * force
      }
      const slows = drag * (0.35 + 0.65 * away)
      ax -= vx * slows
      ay -= vy * slows
      vx += ax * dt
      vy += ay * dt
      d[at + VX] = vx
      d[at + VY] = vy
      d[at + X] = x + vx * dt
      d[at + Y] = y + vy * dt

      const slow = Math.abs(vx) + Math.abs(vy) < 3 && Math.abs(ax) + Math.abs(ay) < 14
      const grown = Math.abs((d[at + TO_RADIUS] ?? 0) - (d[at + RADIUS] ?? 0)) < 0.04
      if (wait > 0) continue
      if (!slow || !grown) quiet = false
      else if (d[at + MELTS] === 1) this.#remove(i)
    }

    for (const ring of this.#rings) ring.age += dt
    this.#rings = this.#rings.filter(({ age, end }) => age < end)
    if (!quiet) return
    if (!pointer) for (let i = this.#count - 1; i >= 0; i--) this.#arrive(i)
    this.#resting = true
  }
}
