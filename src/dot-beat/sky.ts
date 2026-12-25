import type { Brush } from './brush'
import type { Sound } from './ear'
import { Glow } from './glow'
import { bandAt, chance, clamp, type View } from './view'

/** Rows of the land, from the nearest to the farthest. */
const ROWS = 46
const NEAREST = 1
const BETWEEN = 0.13
/** Dots from the left to the right of one row, an odd number so that one is in the middle. */
const ACROSS = 91
/** From 0 in the middle to 1 at both ends. */
function sideOf(i: number): number {
  return Math.abs((i / (ACROSS - 1)) * 2 - 1)
}
/** How far the land goes to each side, at the distance 1, in widths of the picture. */
const WIDE = 1.9
/** From the left to the right: flat where the way goes, and higher to the sides. */
const SLOPE = Float32Array.from({ length: ACROSS }, (_, i) => {
  const valley = clamp((sideOf(i) - 0.1) / 0.5)
  return valley * valley * (3 - 2 * valley)
})
const STARS = 90
/** Pixels of the picture for one place of the outline that hides what is behind it. */
const CELL = 2

/**
 * A land of dots that runs towards the reader, under a sun that beats. The mountains at the horizon
 * are the sound of this moment, and they come nearer for as long as there is any.
 */
export class Sky implements View {
  #width = 0
  #height = 0
  #horizon = 0
  /** Heights of the land. Each row was the sound of one moment. */
  readonly #land = new Float32Array(ROWS * ACROSS)
  /** The row that is the farthest one now. */
  #last = 0
  /** From 0 to 1: how far the land has moved on to the next row. */
  #moved = 0
  #speed = 0
  #rows = 0
  #swell = 0
  #bounce = 0
  #beats = 0
  #flashes = 0
  /** The sun, the stars, and after them the farthest row. */
  readonly #glow = new Glow()
  /** Where the light of the last beat is, as a share of the way from the horizon to here. */
  #light = 2
  #strength = 0
  readonly #fresh = new Float32Array(ACROSS)
  #outline = new Float32Array(0)

  constructor() {
    for (let row = 0; row < ROWS; row++) this.#rise(row, null)
    this.#last = ROWS - 1
    this.#glow.fit(2 + ACROSS)
  }

  resize(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.#horizon = height * 0.6
    this.#outline = new Float32Array(Math.ceil(width / CELL) + 1)
  }

  step(sound: Sound, dt: number): boolean {
    this.#glow.tick(dt)
    if (sound.beats !== this.#beats) {
      this.#beats = sound.beats
      this.#bounce += 1.6 * sound.beat
    }
    if (sound.flashes !== this.#flashes) {
      this.#flashes = sound.flashes
      this.#light = 0
      this.#strength = sound.flash
    }
    const sounds = sound.level > 0
    const wanted = sounds ? 5 + 9 * sound.level + 9 * sound.beat : 0
    this.#speed += (wanted - this.#speed) * (1 - Math.exp(-dt * 3))
    this.#moved += this.#speed * dt
    while (this.#moved >= 1) {
      this.#moved -= 1
      this.#last = (this.#last + 1) % ROWS
      this.#rise(this.#last, this.#fresh)
    }
    for (let i = 0; i < ACROSS; i++) {
      const at = (sideOf(i) - 0.1) / 0.85
      // One clear tone is a hill, and not a needle that cuts the sun.
      const beside = bandAt(sound.bands, at - 0.035) + bandAt(sound.bands, at + 0.035)
      this.#fresh[i] = this.#glow.at(2 + i, 0.5 * bandAt(sound.bands, at) + 0.25 * beside)
    }
    this.#bounce += ((sound.low * 0.08 - this.#swell) * 240 - this.#bounce * 14) * dt
    this.#swell += this.#bounce * dt
    this.#light += dt * 1.9
    return (
      this.#speed > 0.15 || this.#light < 1.2 || Math.abs(this.#swell) > 0.001 || sound.high > 0.01
    )
  }

  /** Makes a new row of land, of nothing but ground when no sound is given. */
  #rise(row: number, bands: Float32Array | null): void {
    const seed = ++this.#rows
    for (let i = 0; i < ACROSS; i++) {
      const hills =
        0.5 +
        0.28 * Math.sin(i * 0.34 + seed * 0.21) +
        0.22 * Math.sin(i * 0.83 - seed * 0.33 + 1.7)
      const loud = bands?.[i] ?? 0
      this.#land[row * ACROSS + i] = (SLOPE[i] ?? 0) * (0.2 * hills + loud * (0.55 + 0.5 * hills))
    }
  }

  draw(sound: Sound, brush: Brush): void {
    this.#ground(sound.bands, brush, null)
    this.#sun(
      1 + this.#swell,
      this.#glow.at(0, clamp(sound.low * 0.7 + sound.flash * 0.6)),
      brush,
      null,
    )
    this.#stars(this.#glow.at(1, sound.high), brush)
  }

  gauge(level: number, brush: Brush): void {
    this.#ground(null, brush, level)
    this.#sun(1, 0, brush, level)
    this.#stars(0, brush)
  }

  /** From the nearest row to the farthest, and each hides what is behind it. */
  #ground(bands: Float32Array | null, brush: Brush, level: number | null): void {
    const outline = this.#outline
    outline.fill(this.#height + 40)
    const middle = this.#width / 2
    const deep = this.#height - this.#horizon
    const tall = this.#height * 0.5
    const reach = Math.max(this.#width, this.#height * 1.4) * WIDE
    const end = NEAREST + (ROWS - 1) * BETWEEN
    for (let away = 0; away < ROWS; away++) {
      const row = (this.#last + 1 + away) % ROWS
      const z = NEAREST + (away - this.#moved) * BETWEEN
      if (z < NEAREST - BETWEEN) continue
      const share = clamp((end - z) / (end - NEAREST))
      // The farthest rows rise out of the horizon and do not jump into being.
      const isLast = away === ROWS - 1
      const near = clamp(share * 5 + (isLast ? 0.7 : 0))
      const lit = Math.exp(-(((share - this.#light) * 7) ** 2)) * this.#strength
      const half = reach / 2 / z ** 0.8
      const flat = this.#horizon + deep / z ** 1.5 - deep / end ** 1.5
      const lifts = tall / z ** 0.5
      let beforeX = -1
      let beforeY = 0
      for (let i = 0; i < ACROSS; i++) {
        const x = middle + ((i / (ACROSS - 1)) * 2 - 1) * half
        const old = this.#land[row * ACROSS + i] ?? 0
        const land = isLast && bands ? Math.max(old, (SLOPE[i] ?? 0) * (this.#fresh[i] ?? 0)) : old
        const y = flat - land * lifts
        const cell = Math.round(x / CELL)
        const inside = cell >= 0 && cell < outline.length
        if (inside && y <= (outline[cell] ?? 0) + 1) {
          const size = (0.75 + 1.75 * share * share) * (0.85 + 0.5 * clamp(land))
          const high = clamp(land * 1.5 - 0.2)
          brush.dot(
            x,
            y,
            size + lit * 0.7,
            near * (0.3 + 0.35 * share + 0.4 * high + 0.5 * lit),
            level === null ? high * 0.9 + lit : 0,
          )
        }
        // A line to the dot before, or what is behind would shine through between the two.
        const from = Math.round(beforeX / CELL)
        if (i > 0 && cell >= 0 && from < outline.length)
          for (let at = Math.max(0, from); at <= Math.min(cell, outline.length - 1); at++) {
            const part = cell === from ? 1 : (at - from) / (cell - from)
            const line = beforeY + (y - beforeY) * part
            if (line < (outline[at] ?? 0)) outline[at] = line
          }
        beforeX = x
        beforeY = y
      }
    }
  }

  #sun(size: number, loud: number, brush: Brush, level: number | null): void {
    const { radius, middle, center } = this.#place()
    const gap = Math.max(5, radius / 13)
    const rows = Math.ceil(radius / gap / 0.87)
    for (let row = -rows; row <= rows; row++) {
      for (let column = -rows; column <= rows; column++) {
        const dx = column + (row % 2 === 0 ? 0 : 0.5)
        const dy = row * 0.87
        const far = Math.sqrt(dx * dx + dy * dy) * gap
        if (far > radius + gap * 0.3) continue
        const x = middle + dx * gap * size
        const y = center + dy * gap * size
        if (y > (this.#outline[Math.round(x / CELL)] ?? 0) - 1) continue
        const down = (dy * gap) / radius
        // Thinner and thinner to the horizon, as in haze.
        const haze = 1 - Math.max(0, down + 0.25) * (row % 3 === 0 ? 0.95 : 0.4)
        const on = level === null ? 1 : clamp((level * 1.7 + down * 0.85 - 0.75) * 7)
        const full = level === null ? 0.2 + 0.27 * loud : 0.14 + 0.24 * on
        brush.dot(
          x,
          y,
          gap * full * haze,
          level === null ? 0.5 + 0.5 * loud : 0.45 + 0.5 * on,
          level === null ? loud * 1.6 : on,
        )
      }
    }
    if (level !== null) return
    // A beat leaves the sun as a ring.
    const out = radius * (1.1 + this.#light * 1.5)
    const left = clamp(1 - this.#light / 1.1) * this.#strength
    if (left < 0.02) return
    const dots = Math.round((2 * Math.PI * out) / gap / 1.3)
    for (let i = 0; i < dots; i++) {
      const angle = (i / dots) * 2 * Math.PI
      const x = middle + Math.cos(angle) * out
      const y = center + Math.sin(angle) * out
      if (y < (this.#outline[Math.round(x / CELL)] ?? 0)) brush.dot(x, y, gap * 0.2, left * 0.8, 1)
    }
  }

  /** Where the sun is. */
  #place() {
    const radius = this.#height * 0.27
    return { radius, middle: this.#width / 2, center: this.#horizon - radius * 0.62 }
  }

  #stars(high: number, brush: Brush): void {
    const { radius, middle, center } = this.#place()
    for (let star = 0; star < STARS; star++) {
      const x = chance(star) * this.#width
      const y = chance(star + 0.5) * this.#horizon * 0.9
      if (y > (this.#outline[Math.round(x / CELL)] ?? 0) - 3) continue
      if (Math.hypot(x - middle, y - center) < radius * 1.15) continue
      const twinkle = clamp(high * 2.2 - chance(star + 0.7)) * 1.4
      brush.dot(
        x,
        y,
        0.6 + 0.5 * chance(star + 0.2) + twinkle,
        0.3 + 0.35 * chance(star + 0.9) + twinkle,
        twinkle,
      )
    }
  }
}
