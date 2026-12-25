import type { Brush } from './brush'
import type { Sound } from './ear'
import { Glow } from './glow'
import { bandAt, clamp, type View } from './view'

/** Rows under the ground, where the bars are seen again as in water. */
const DEEP = 5
/** Seconds that the highest dot of a bar stays up before it falls. */
const HOLDS = 0.18
const FALLS = 34

/**
 * The spectrum as columns of dots, low tones on the left and high ones on the right, each octave as
 * wide as the next. The highest dot of each stays in the air for a moment.
 */
export class Bars implements View {
  #gap = 8
  #left = 0
  #ground = 0
  #columns = 0
  #rows = 0
  #high = new Float32Array(0)
  #top = new Float32Array(0)
  #speed = new Float32Array(0)
  #held = new Float32Array(0)
  /** Where the light of the last beat is, in rows from the ground. */
  #wave = Number.POSITIVE_INFINITY
  #strength = 0
  #flashes = 0
  /** Of every column, how high it stands. */
  readonly #stands = new Glow()
  /** Of every dot over the ground. */
  readonly #glow = new Glow()

  resize(width: number, height: number): void {
    const gap = Math.min(10, Math.max(6, width / 90))
    this.#gap = gap
    this.#columns = Math.max(4, Math.floor(width / gap))
    this.#rows = Math.max(4, Math.floor(height / gap) - DEEP - 1)
    this.#left = (width - (this.#columns - 1) * gap) / 2
    this.#ground = (this.#rows + 0.5) * gap
    this.#high = new Float32Array(this.#columns)
    this.#top = new Float32Array(this.#columns)
    this.#speed = new Float32Array(this.#columns)
    this.#held = new Float32Array(this.#columns)
    this.#stands.fit(this.#columns)
    this.#glow.fit(this.#columns * this.#rows)
  }

  step(sound: Sound, dt: number): boolean {
    this.#stands.tick(dt)
    this.#glow.tick(dt)
    if (sound.flashes !== this.#flashes) {
      this.#flashes = sound.flashes
      this.#wave = 0
      this.#strength = sound.flash
    }
    this.#wave += dt * 60
    let moves = this.#wave < this.#rows + 6
    for (let column = 0; column < this.#columns; column++) {
      const loud = this.#stands.at(column, bandAt(sound.bands, column / (this.#columns - 1)))
      const high = loud * (this.#rows - 2)
      this.#high[column] = high
      let top = this.#top[column] ?? 0
      let speed = this.#speed[column] ?? 0
      let held = (this.#held[column] ?? 0) - dt
      if (high >= top) {
        top = high
        speed = 0
        held = HOLDS
      } else if (held <= 0) {
        speed += FALLS * dt
        top = Math.max(high, top - speed * dt)
      }
      this.#top[column] = top
      this.#speed[column] = speed
      this.#held[column] = held
      if (top > 0) moves = true
    }
    return moves
  }

  draw(_: Sound, brush: Brush): void {
    const gap = this.#gap
    for (let column = 0; column < this.#columns; column++) {
      const x = this.#left + column * gap
      const high = this.#high[column] ?? 0
      const top = this.#top[column] ?? 0
      for (let row = 0; row < this.#rows; row++) {
        const away = (row - this.#wave) / 2.2
        const light = this.#strength * Math.exp(-away * away) * (1 - row / this.#rows)
        const on = this.#glow.at(
          row * this.#columns + column,
          clamp(Math.max(high - row, light * 0.6)),
        )
        const up = row / this.#rows
        // The lowest row is the ground, that is there also in silence.
        const rest = row === 0 ? 0.24 : 0.12
        brush.dot(
          x,
          this.#ground - (row + 0.5) * gap,
          gap * (rest + on * (0.42 - 0.09 * up - rest)),
          rest * 2 + on * (0.92 - rest * 2),
          on * (0.35 + up * 1.6),
        )
      }
      if (top > 0.4) brush.dot(x, this.#ground - (top + 0.9) * gap, gap * 0.36, clamp(top / 2), 1)
      for (let row = 0; row < DEEP; row++) {
        const on = clamp(high * 0.4 - row)
        const deep = 1 - (row + 0.5) / DEEP
        brush.dot(
          x,
          this.#ground + (row + 0.9) * gap,
          gap * (0.08 + 0.22 * on * (0.4 + 0.6 * deep)),
          deep * (0.12 + 0.5 * on),
          on * 0.4,
        )
      }
    }
  }

  gauge(level: number, brush: Brush): void {
    const gap = this.#gap
    for (let column = 0; column < this.#columns; column++) {
      for (let row = 0; row < this.#rows; row++) {
        const on = level > 0 ? clamp((level * this.#columns - column) / 3) * (row < 4 ? 1 : 0) : 0
        brush.dot(
          this.#left + column * gap,
          this.#ground - (row + 0.5) * gap,
          gap * (row === 0 ? 0.24 + 0.1 * on : 0.12 + 0.22 * on),
          row === 0 ? 0.48 + 0.42 * on : 0.24 + 0.66 * on,
          on,
        )
      }
    }
  }
}
