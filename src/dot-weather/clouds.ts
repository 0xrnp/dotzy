import { noise, smooth } from '../engine/painters/shared'
import type { Sky } from './sky'

/** The balls that a cloud is made of: across, over its foot, and how large, in sizes of the cloud. */
const PUFFS = [
  [-1.42, 0.2, 0.42],
  [-0.92, 0.42, 0.62],
  [-0.3, 0.78, 0.82],
  [0.36, 0.62, 0.78],
  [0.92, 0.36, 0.6],
  [1.4, 0.16, 0.4],
  [0.02, 0.24, 0.8],
] as const
const MOST = 11
/** Pixels a second that a cloud drifts in still air, and in a storm. */
const DRIFT = 5
const BLOWN = 60

/** Where a cloud is, and how large. Those that are far are above, small and slow. */
interface Cloud {
  x: number
  foot: number
  size: number
  /** From 0 to 1, while it comes or goes. */
  there: number
  seed: number
}

/**
 * The dots of the sky stand in rows and never move. Clouds and fog go through them, and make them
 * larger or smaller, as the light of a display that is made of lamps.
 */
export class Lattice {
  gap = 8
  columns = 0
  rows = 0
  /** How much cloud is in front of the sky at each dot, and how much light is on it. */
  cover = new Float32Array(0)
  light = new Float32Array(0)
  #width = 0
  #height = 0
  #drift = 0

  fit(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.gap = Math.min(8, Math.max(5, 3.8 + width / 300))
    this.columns = Math.ceil(width / this.gap)
    this.rows = Math.ceil(height / this.gap)
    this.cover = new Float32Array(this.columns * this.rows)
    this.light = new Float32Array(this.columns * this.rows)
  }

  /** The clouds go on. Kept as a way and not as a time, or a change of wind would make them jump. */
  drift(dt: number, wind: number): void {
    this.#drift += dt * (DRIFT + BLOWN * wind)
  }

  at(x: number, y: number): number {
    const column = Math.floor(x / this.gap)
    const row = Math.floor(y / this.gap)
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return 0
    return this.cover[row * this.columns + column] ?? 0
  }

  fill(sky: Sky, time: number): void {
    this.cover.fill(0)
    this.light.fill(0)
    if (sky.fog > 0.01) this.#fog(sky.fog, time)
    if (sky.dark > 0.3) this.#ceiling(smooth((sky.dark - 0.3) / 0.7), time)
    // The far ones first, so that a near one is in front of them.
    for (let i = 0; i < MOST; i++) {
      const there = smooth(sky.cloud * MOST - i)
      if (there > 0.01) this.#cloud(this.#place(i, there, sky), time)
    }
  }

  #place(i: number, there: number, sky: Sky): Cloud {
    const near = ((i * 5) % MOST) / (MOST - 1)
    const full = Math.min(this.#width * 0.17, this.#height * 0.2, 118)
    const size = full * (0.4 + 0.72 * near)
    const room = this.#width + size * 4.4
    const way = noise(i * 3.7 + 0.4) * 0.12 + ((i * 0.618034 + 0.13) % 1)
    const x = (way * room + this.#drift * (0.45 + 0.75 * near)) % room
    const high = 0.17 + 0.2 * near + 0.09 * noise(i * 9.1) + 0.03 * sky.dark
    return { x: x - size * 2.2, foot: this.#height * high, size, there, seed: i }
  }

  #cloud({ x, foot, size, there, seed }: Cloud, time: number): void {
    const { gap, columns, rows, cover, light } = this
    const flip = noise(seed * 5.3) < 0.5 ? -1 : 1
    const left = Math.max(0, Math.floor((x - size * 2) / gap))
    const right = Math.min(columns - 1, Math.ceil((x + size * 2) / gap))
    const top = Math.max(0, Math.floor((foot - size * 1.75) / gap))
    const bottom = Math.min(rows - 1, Math.ceil((foot + gap) / gap))
    const balls = PUFFS.map(([across, up, wide], k) => {
      const breath = 1 + 0.05 * Math.sin(time * 0.35 + k * 1.9 + seed)
      const own = 0.88 + 0.26 * noise(seed * 7.1 + k * 1.3)
      const radius = size * wide * own * breath * (0.5 + 0.5 * there)
      return { x: x + across * flip * size, y: foot - up * size, radius }
    })
    for (let row = top; row <= bottom; row++) {
      const py = (row + 0.5) * gap
      for (let column = left; column <= right; column++) {
        const px = (column + 0.5) * gap
        let front = 0
        let lit = 0
        let deep = 0
        for (const ball of balls) {
          const dx = (px - ball.x) / ball.radius
          const dy = (py - ball.y) / ball.radius
          const inside = 1 - dx * dx - dy * dy
          if (inside <= 0) continue
          const z = Math.sqrt(inside)
          deep = Math.max(deep, inside)
          if (z * ball.radius <= front) continue
          front = z * ball.radius
          // The light comes from the upper right, where the sun is.
          lit = 0.42 * dx - 0.72 * dy + 0.36 * z
        }
        if (deep <= 0) continue
        // Its foot is flat, and stands in the shade of all that is above.
        const over = (foot - py) / size
        const edge = smooth(deep * 3.4) * smooth(over * 5 + 0.5) * there
        if (edge < 0.02) continue
        const at = row * columns + column
        cover[at] = Math.max(edge, (cover[at] ?? 0) * (1 - edge))
        const shade = Math.min(1, Math.max(0, lit * 0.78 + 0.12 + over * 0.2))
        light[at] = shade * edge + (light[at] ?? 0) * (1 - edge)
      }
    }
  }

  /** In a storm the clouds are one roof. */
  #ceiling(dark: number, time: number): void {
    const { gap, columns, rows, cover, light } = this
    const deep = this.#height * 0.26 * dark
    const last = Math.min(rows, Math.ceil((deep * 1.5) / gap))
    for (let row = 0; row < last; row++)
      for (let column = 0; column < columns; column++) {
        const x = column * gap + this.#drift * 0.6
        const wave = Math.sin(x * 0.011) + 0.6 * Math.sin(x * 0.027 + 2 + time * 0.05)
        const edge = smooth((deep * (1 + 0.22 * wave) - row * gap) / (gap * 5)) * dark
        const at = row * columns + column
        cover[at] = edge
        light[at] = edge * (0.2 + 0.12 * Math.sin(x * 0.034 + row * 0.7))
      }
  }

  /** Banks that lie over each other, and drift to both sides. */
  #fog(fog: number, time: number): void {
    const { gap, columns, rows, cover, light } = this
    const height = this.#height
    for (let bank = 0; bank < 6; bank++) {
      const way = bank % 2 ? -1 : 1
      const middle = height * (0.3 + bank * 0.128)
      const phase = time * way * (0.1 + 0.03 * bank) + bank * 2.1
      for (let column = 0; column < columns; column++) {
        const x = (column * gap) / 130
        const swell = Math.sin(x * 0.8 - phase) + 0.55 * Math.sin(x * 1.9 + phase * 0.7 + bank)
        const thick = height * (0.07 + 0.042 * swell)
        if (thick < gap * 0.4) continue
        const foot = middle + height * 0.018 * Math.sin(x * 0.6 + phase * 0.5)
        const from = Math.max(0, Math.floor((foot - thick) / gap))
        const to = Math.min(rows - 1, Math.ceil((foot + thick) / gap))
        for (let row = from; row <= to; row++) {
          const away = Math.abs((row + 0.5) * gap - foot) / thick
          if (away >= 1) continue
          const at = row * columns + column
          const much = smooth(1 - away) * fog * Math.min(1, thick / (height * 0.05))
          cover[at] = Math.max(cover[at] ?? 0, much)
          light[at] = Math.max(light[at] ?? 0, much * (0.3 + 0.42 * (1 - away)))
        }
      }
    }
  }
}
