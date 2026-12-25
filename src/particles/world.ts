import { ringLift } from '../dot-field/pattern'
import { noise } from '../engine/painters/shared'
import type { Pen } from './pen'

export interface Wave {
  x: number
  y: number
  age: number
}

/** What every pattern knows about the place it is in. */
export interface World {
  width: number
  height: number
  /** Seconds that the pattern has moved by itself. They pass faster with more speed. */
  time: number
  /** Pixels between two dots that are still joined. 0 is for the pattern to choose. */
  reach: number
  /** `on` goes from 0 to 1 when it arrives, and back when it leaves. */
  pointer: { x: number; y: number; on: number }
  waves: readonly Wave[]
}

export interface Pattern {
  /** Dots for a place of this size, when the page does not say. */
  usual(width: number, height: number): number
  /** Has this many dots from now on. Those that are there stay where they are. */
  resize(count: number, world: World): void
  /**
   * `drift` seconds pass for what moves by itself, and `dt` for what answers. Returns true while
   * an answer still goes on.
   */
  step(world: World, drift: number, dt: number): boolean
  draw(world: World, pen: Pen): void
}

/** How much the waves lift a dot at this place, from 0 to 1. */
export function waveAt(waves: readonly Wave[], x: number, y: number): number {
  let most = 0
  for (const wave of waves) {
    const dx = x - wave.x
    const dy = y - wave.y
    const lift = ringLift(Math.sqrt(dx * dx + dy * dy), wave.age)
    if (lift > most) most = lift
  }
  return most
}

/** One number for each dot. The ones from `from` on are made by `fill`, which sees no other dots. */
export function numbers(
  old: Float32Array<ArrayBuffer>,
  count: number,
  fill: (i: number) => number,
): Float32Array<ArrayBuffer> {
  const next = new Float32Array(count)
  next.set(old.subarray(0, count))
  for (let i = old.length; i < count; i++) next[i] = fill(i)
  return next
}

export const none = () => new Float32Array(0)

/** Chance that is the same on every visit. */
export const chance = (i: number, kind: number) => noise(i * 1.37 + kind * 17.9 + 0.5)

/**
 * A place for each dot, as shares of the width and the height. However many there are, they are
 * spread evenly, but not in rows: each step is an irrational part of the whole.
 */
export const spreadX = (i: number) => (0.5 + i * 0.7548776662 + chance(i, 1) * 0.06) % 1
export const spreadY = (i: number) => (0.5 + i * 0.569840291 + chance(i, 2) * 0.06) % 1

export const between = (from: number, to: number, share: number) => from + (to - from) * share

const PULL = 26
const BRAKE = 7.5

/** How far each dot has been pushed from its way. It swings back by itself. */
export class Pushes {
  x = none()
  y = none()
  #vx = none()
  #vy = none()

  resize(count: number): void {
    const zero = () => 0
    this.x = numbers(this.x, count, zero)
    this.y = numbers(this.y, count, zero)
    this.#vx = numbers(this.#vx, count, zero)
    this.#vy = numbers(this.#vy, count, zero)
  }

  /** `fx` and `fy` are what pushes it now, in pixels per second and second. */
  step(i: number, fx: number, fy: number, dt: number): boolean {
    const x = this.x[i] ?? 0
    const y = this.y[i] ?? 0
    const brake = Math.exp(-BRAKE * dt)
    const vx = ((this.#vx[i] ?? 0) + (fx - x * PULL) * dt) * brake
    const vy = ((this.#vy[i] ?? 0) + (fy - y * PULL) * dt) * brake
    if (Math.abs(x) + Math.abs(y) < 0.04 && Math.abs(vx) + Math.abs(vy) < 0.4) {
      this.x[i] = this.y[i] = this.#vx[i] = this.#vy[i] = 0
      return false
    }
    this.#vx[i] = vx
    this.#vy[i] = vy
    this.x[i] = x + vx * dt
    this.y[i] = y + vy * dt
    return true
  }
}
