import { smooth } from '../engine/painters/shared'
import { grain, type Pen } from './pen'
import {
  between,
  chance,
  none,
  numbers,
  type Pattern,
  Pushes,
  spreadX,
  spreadY,
  type World,
  waveAt,
} from './world'

const ROOM = 2100
const MOST_USUAL = 360
const EDGE = 26
/** From here on a flake is near enough to see that it is a crystal. */
const CRYSTAL = 0.72
/** How far flakes go out of the way of the pointer. */
const APART = 120
/** Pixels between two dots of the snow on the ground. */
const GROUND = 5
/** Rows of dots on the ground, usually and at the most. */
const DEEP = 1.9
const DEEPEST = 7

/** Snow that falls in still air, parts around the pointer, and lies on the ground. */
export class Snow implements Pattern {
  #x = none()
  #y = none()
  #depth = none()
  #px = none()
  #py = none()
  #pushes = new Pushes()
  /** Rows of snow that lie on each part of the ground. */
  #ground = none()

  usual(width: number, height: number): number {
    return Math.min(MOST_USUAL, Math.max(26, (width * height) / ROOM))
  }

  resize(count: number, world: World): void {
    this.#x = numbers(this.#x, count, spreadX)
    this.#y = numbers(this.#y, count, spreadY)
    this.#depth = numbers(this.#depth, count, (i) => chance(i, 43) ** 2.2)
    this.#px = new Float32Array(count)
    this.#py = new Float32Array(count)
    this.#pushes.resize(count)
    this.step(world, 0, 0)
  }

  step(world: World, drift: number, dt: number): boolean {
    const { width, height, time, pointer, waves } = world
    const wide = Math.ceil(width / GROUND)
    if (this.#ground.length !== wide)
      this.#ground = numbers(this.#ground, wide, (i) => DEEP * dune(i))
    let answers = false
    for (let i = 0; i < this.#x.length; i++) {
      const depth = this.#depth[i] ?? 0
      const sway = Math.sin(time * between(0.35, 0.8, chance(i, 44)) + i * 1.7)
      const x = (this.#x[i] ?? 0) + ((between(1, 5, depth) + 9 * sway * depth) * drift) / width
      let y = (this.#y[i] ?? 0) + (between(13, 44, depth) * drift) / height
      const px = x * (width + 2 * EDGE) - EDGE + (this.#pushes.x[i] ?? 0)
      const py = y * (height + 2 * EDGE) - EDGE + (this.#pushes.y[i] ?? 0)
      const under = Math.floor(px / GROUND)
      const lies = (this.#ground[under] ?? 0) * GROUND * 0.6
      if (py > height - lies && drift > 0 && y < 1) {
        // It has landed, and a new one starts above.
        if (under >= 0 && under < wide) this.#pile(under, 0.5 + depth)
        y = 0
      }
      this.#x[i] = x - Math.floor(x)
      this.#y[i] = y - Math.floor(y)
      this.#px[i] = px
      this.#py[i] = py
      let fx = 0
      let fy = 0
      const near = 0.45 + 0.55 * depth
      if (pointer.on > 0) {
        const dx = px - pointer.x
        const dy = py - pointer.y
        const far = Math.sqrt(dx * dx + dy * dy) || 1
        if (far < APART) {
          const push = smooth(1 - far / APART) * 2300 * near * pointer.on
          fx += (dx / far) * push
          fy += (dy / far) * push
        }
      }
      for (const wave of waves) {
        const lift = waveAt([wave], px, py) * near
        if (lift === 0) continue
        const dx = px - wave.x
        const dy = py - wave.y
        const far = Math.sqrt(dx * dx + dy * dy) || 1
        fx += (dx / far) * lift * 4200
        fy += (dy / far) * lift * 4200
      }
      if (this.#pushes.step(i, fx, fy, dt)) answers = true
    }
    // As much melts as falls, so the ground looks like this for ever.
    if (drift > 0)
      for (let i = 0; i < wide; i++) {
        const deep = this.#ground[i] ?? 0
        this.#ground[i] = deep + (DEEP * dune(i) - deep) * (1 - Math.exp(-drift * 0.05))
      }
    return answers
  }

  /** Lays a flake down, on the lowest of the places beside it. */
  #pile(at: number, much: number): void {
    let lowest = at
    for (const beside of [at - 1, at + 1, at - 2, at + 2])
      if ((this.#ground[beside] ?? DEEPEST) < (this.#ground[lowest] ?? DEEPEST)) lowest = beside
    this.#ground[lowest] = Math.min(DEEPEST, (this.#ground[lowest] ?? 0) + much)
  }

  draw(world: World, pen: Pen): void {
    const { width, height, time } = world
    for (let i = 0; i < this.#x.length; i++) {
      const depth = this.#depth[i] ?? 0
      const x = this.#px[i] ?? 0
      const y = this.#py[i] ?? 0
      const lift = waveAt(world.waves, x, y)
      const strength = between(0.26, 0.8, depth) + lift * 0.4
      if (depth < CRYSTAL) {
        pen.dot(x, y, between(1.3, 3.6, depth / CRYSTAL), strength)
        continue
      }
      const turn = time * between(-0.5, 0.5, chance(i, 45)) + i
      const arm = between(3.6, 5.2, (depth - CRYSTAL) / (1 - CRYSTAL))
      pen.dot(x, y, 2, strength)
      for (let k = 0; k < 6; k++) {
        const dx = Math.cos(turn + (k * Math.PI) / 3)
        const dy = Math.sin(turn + (k * Math.PI) / 3)
        pen.dot(x + dx * arm, y + dy * arm, 1.9, strength)
        pen.dot(x + dx * arm * 1.85, y + dy * arm * 1.85, 1.4, strength * 0.75)
      }
    }
    const left = (width - (this.#ground.length - 1) * GROUND) / 2
    for (let i = 0; i < this.#ground.length; i++) {
      const deep = this.#ground[i] ?? 0
      for (let row = 0; row < deep; row++) {
        const top = Math.min(1, deep - row)
        const lift = waveAt(world.waves, left + i * GROUND, height - 2.5 - row * GROUND)
        pen.dot(
          left + i * GROUND,
          height - 2.5 - row * GROUND - lift * 9,
          0.9 + 1.4 * top,
          (0.24 + 0.26 * top) * grain(i * 5 + row * 31) + lift * 0.4,
        )
      }
    }
  }
}

/** How deep snow lies along the ground, for a depth of 1. */
const dune = (i: number) =>
  Math.max(
    0.4,
    0.95 +
      0.6 * Math.sin(i * 0.053) +
      0.32 * Math.sin(i * 0.173 + 2) +
      0.18 * Math.sin(i * 0.41 + 4),
  )
