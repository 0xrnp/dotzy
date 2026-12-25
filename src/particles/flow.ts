import { smooth } from '../engine/painters/shared'
import { grain, type Pen } from './pen'
import {
  between,
  chance,
  none,
  numbers,
  type Pattern,
  spreadX,
  spreadY,
  type World,
  waveAt,
} from './world'

const ROOM = 3300
const MOST_USUAL = 260
/** Dots in a tail, and pixels from one to the next. */
const TAIL = 18
const STEP = 4.6
const EDGE = 40
/** How far the stream goes around the pointer. */
const AROUND = 130

/** Dots that go along a stream which nobody sees, each with a tail like a wire. */
export class Flow implements Pattern {
  #x = none()
  #y = none()
  #pace = none()
  /** Seconds it has been there, and how long it stays. */
  #age = none()
  #stay = none()
  /** Pixels since the last dot of the tail was left behind. */
  #since = none()
  #tailX = none()
  #tailY = none()
  /** The newest dot of each tail. */
  #newest = new Uint8Array(0)
  #length = new Uint8Array(0)
  #turns = 0
  #vx = 0
  #vy = 0

  usual(width: number, height: number): number {
    return Math.min(MOST_USUAL, Math.max(22, (width * height) / ROOM))
  }

  resize(count: number, world: World): void {
    const old = this.#x.length
    this.#x = numbers(this.#x, count, () => 0)
    this.#y = numbers(this.#y, count, () => 0)
    this.#pace = numbers(this.#pace, count, (i) => between(0.65, 1.35, chance(i, 53)))
    this.#age = numbers(this.#age, count, () => 0)
    this.#stay = numbers(this.#stay, count, () => 1)
    this.#since = numbers(this.#since, count, () => 0)
    this.#tailX = numbers(this.#tailX, count * TAIL, () => 0)
    this.#tailY = numbers(this.#tailY, count * TAIL, () => 0)
    const newest = new Uint8Array(count)
    newest.set(this.#newest.subarray(0, count))
    this.#newest = newest
    const length = new Uint8Array(count)
    length.set(this.#length.subarray(0, count))
    this.#length = length
    for (let i = old; i < count; i++) {
      this.#begin(i, world)
      this.#age[i] = (this.#stay[i] ?? 1) * chance(i, 54)
    }
  }

  #begin(i: number, { width, height }: World): void {
    const turn = this.#turns++
    this.#x[i] = between(-EDGE, width, spreadX(turn))
    this.#y[i] = between(-EDGE / 2, height + EDGE / 2, spreadY(turn))
    this.#age[i] = 0
    this.#stay[i] = between(5, 11, chance(turn, 55))
    this.#length[i] = 0
    this.#since[i] = STEP
  }

  /** The stream at a place. Made from one height, so it never gathers dots nor loses them. */
  #stream(x: number, y: number, { time, pointer }: World): void {
    const a = x * 0.0042 + y * 0.0021 + time * 0.05
    const b = x * -0.0026 + y * 0.0058 - time * 0.037
    const c = x * 0.0087 + y * 0.0073 + time * 0.061
    let vx = 40 + 30 * Math.cos(a) * 0.5 + 44 * Math.cos(b + 1.3) + 15 * Math.cos(c)
    let vy = -30 * Math.cos(a) + 20 * Math.cos(b + 1.3) - 18 * Math.cos(c)
    if (pointer.on > 0) {
      const dx = x - pointer.x
      const dy = y - pointer.y
      const far = Math.sqrt(dx * dx + dy * dy) || 1
      if (far < AROUND) {
        const share = smooth(1 - far / AROUND) * pointer.on
        const inwards = (vx * dx + vy * dy) / far
        // What would run into it turns to the side it is on already. What comes straight at it does
        // not turn at all, or it would tremble between the two sides.
        const turned = (vx * -dy + vy * dx) / far / (Math.hypot(vx, vy) || 1)
        vx += (dx / far) * (share * 80 - Math.min(0, inwards) * share * 1.2)
        vy += (dy / far) * (share * 80 - Math.min(0, inwards) * share * 1.2)
        vx += (-dy / far) * turned * share * 55
        vy += (dx / far) * turned * share * 55
      }
    }
    this.#vx = vx
    this.#vy = vy
  }

  step(world: World, drift: number, dt: number): boolean {
    const { width, height, waves } = world
    for (let i = 0; i < this.#x.length && drift > 0; i++) {
      let x = this.#x[i] ?? 0
      let y = this.#y[i] ?? 0
      this.#stream(x, y, world)
      const pace = (this.#pace[i] ?? 1) * drift
      let mx = this.#vx * pace
      let my = this.#vy * pace
      for (const wave of waves) {
        const lift = waveAt([wave], x, y)
        if (lift === 0) continue
        const far = Math.hypot(x - wave.x, y - wave.y) || 1
        mx += ((x - wave.x) / far) * lift * 120 * dt
        my += ((y - wave.y) / far) * lift * 120 * dt
      }
      x += mx
      y += my
      this.#x[i] = x
      this.#y[i] = y
      this.#age[i] = (this.#age[i] ?? 0) + drift
      const since = (this.#since[i] ?? 0) + Math.sqrt(mx * mx + my * my)
      this.#since[i] = since
      if (since >= STEP) {
        this.#since[i] = since % STEP
        const at = ((this.#newest[i] ?? 0) + 1) % TAIL
        this.#newest[i] = at
        this.#tailX[i * TAIL + at] = x
        this.#tailY[i * TAIL + at] = y
        if ((this.#length[i] ?? 0) < TAIL) this.#length[i] = (this.#length[i] ?? 0) + 1
      }
      const gone = x < -EDGE * 2 || x > width + EDGE * 3 || y < -EDGE * 3 || y > height + EDGE * 3
      if (gone || (this.#age[i] ?? 0) > (this.#stay[i] ?? 0)) this.#begin(i, world)
    }
    return false
  }

  draw(world: World, pen: Pen): void {
    const { waves, pointer } = world
    for (let i = 0; i < this.#x.length; i++) {
      const age = this.#age[i] ?? 0
      const left = (this.#stay[i] ?? 0) - age
      const pace = this.#pace[i] ?? 1
      const x = this.#x[i] ?? 0
      const y = this.#y[i] ?? 0
      let up = waves.length > 0 ? waveAt(waves, x, y) : 0
      if (pointer.on > 0) {
        const near = 1 - Math.hypot(x - pointer.x, y - pointer.y) / (AROUND * 1.3)
        up = Math.max(up, smooth(near) * pointer.on * 0.8)
      }
      const strength = smooth(age / 1.2) * smooth(left / 1.6) * between(0.5, 0.95, pace - 0.5)
      const count = this.#length[i] ?? 0
      const newest = this.#newest[i] ?? 0
      for (let k = 0; k < count; k++) {
        const at = i * TAIL + ((newest - k + TAIL) % TAIL)
        const share = 1 - (k + (this.#since[i] ?? 0) / STEP) / TAIL
        if (share <= 0) break
        pen.dot(
          this.#tailX[at] ?? 0,
          this.#tailY[at] ?? 0,
          0.8 + 1.1 * share + up * 0.4,
          strength * share * (0.62 + up * 0.38) * grain(newest - k + i * 13),
        )
      }
      pen.dot(x, y, 2.7 + up * 1.2, strength, true)
    }
  }
}
