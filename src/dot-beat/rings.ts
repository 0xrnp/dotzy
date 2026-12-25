import type { Brush } from './brush'
import { BANDS, type Sound } from './ear'
import { Glow } from './glow'
import { chance, clamp, type View } from './view'

/** Seconds of sound that are on their way from the middle to the edge. */
const DELAY = 0.42
const STEPS = 48
/** Times that the tones from low to high and back go around it. */
const PETALS = 3
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const MOST_SPARKS = 220
const MOST_WAVES = 5

interface Spark {
  x: number
  y: number
  dx: number
  dy: number
  age: number
  life: number
  size: number
}

/**
 * A round body of dots. The sound leaves its middle and runs to the edge, in
 * three petals from low tones to high ones. A beat pushes a ring of dots out of it, and high sounds throw sparks.
 */
export class Rings implements View {
  #width = 0
  #height = 0
  #radius = 0
  #gap = 8
  /** For every dot: its angle, how far it is from the middle, and the band that it shows. */
  #angle = new Float32Array(0)
  #far = new Float32Array(0)
  #band = new Float32Array(0)
  /** The bands of the last moments, one row after another. */
  readonly #past = new Float32Array(STEPS * BANDS)
  /** The low tones of the same moments. They go to all sides, so that a drum is a whole ring. */
  readonly #drum = new Float32Array(STEPS)
  #now = 0
  #clock = 0
  #turned = 0
  #swell = 0
  #speed = 0
  #waves: { age: number; strength: number }[] = []
  #sparks: Spark[] = []
  #beats = 0
  #flashes = 0
  readonly #glow = new Glow()
  #count = 0
  readonly #average = new Float32Array(BANDS)

  resize(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.#radius = Math.min(height * 0.36, width * 0.34)
    this.#gap = Math.min(11, Math.max(5.5, this.#radius / 18))
    // As the seeds of a sunflower: as close together at the edge as in the middle, without lines.
    const count = Math.round(((this.#radius / this.#gap) ** 2 * Math.PI) / 0.92)
    const angles = Array.from({ length: count }, (_, i) => (i * GOLDEN) % (2 * Math.PI))
    const fars = angles.map((_, i) => Math.sqrt((i + 0.5) / count))
    // More room for the low half than for the high one.
    const bands = angles.map(
      (angle) => Math.abs((((angle * PETALS) / (2 * Math.PI)) % 1) * 2 - 1) ** 1.3,
    )
    this.#angle = Float32Array.from(angles)
    this.#far = Float32Array.from(fars)
    this.#band = Float32Array.from(bands)
    this.#glow.fit(count)
  }

  step(sound: Sound, dt: number): boolean {
    this.#clock += dt
    this.#glow.tick(dt)
    this.#turned = (this.#turned + dt * 0.3 * sound.level) % (2 * Math.PI)
    while (this.#clock > DELAY / STEPS) {
      this.#clock -= DELAY / STEPS
      this.#now = (this.#now + 1) % STEPS
      this.#past.set(sound.bands, this.#now * BANDS)
      this.#drum[this.#now] = sound.low
    }
    // A spring, so that the body goes a little past its size and back.
    if (sound.beats !== this.#beats) {
      this.#beats = sound.beats
      this.#speed += 1.9 * sound.beat
    }
    if (sound.flashes !== this.#flashes) {
      this.#flashes = sound.flashes
      if (this.#waves.length < MOST_WAVES) this.#waves.push({ age: 0, strength: sound.beat })
    }
    const pull = (sound.low * 0.1 - this.#swell) * 260 - this.#speed * 15
    this.#speed += pull * dt
    this.#swell += this.#speed * dt
    for (const wave of this.#waves) wave.age += dt
    this.#waves = this.#waves.filter(({ age }) => age < 0.9)
    this.#throw(sound, dt)
    return (
      this.#waves.length > 0 ||
      this.#sparks.length > 0 ||
      Math.abs(this.#swell) > 0.0008 ||
      Math.abs(this.#speed) > 0.01 ||
      this.#past.some((one) => one > 0)
    )
  }

  /** A high band that is suddenly louder than it was throws a spark from its place at the edge. */
  #throw({ bands }: Sound, dt: number): void {
    for (const spark of this.#sparks) {
      const drag = Math.exp(-dt * 1.7)
      spark.dx *= drag
      spark.dy *= drag
      spark.x += spark.dx * dt
      spark.y += spark.dy * dt
      spark.age += dt
    }
    this.#sparks = this.#sparks.filter(({ age, life }) => age < life)
    for (let band = 20; band < BANDS; band++) {
      const loud = bands[band] ?? 0
      const usual = this.#average[band] ?? 0
      this.#average[band] = usual + (loud - usual) * (1 - Math.exp(-dt * 6))
      if (loud - usual < 0.12 || this.#sparks.length >= MOST_SPARKS) continue
      const seed = ++this.#count
      if (chance(seed) > 0.6) continue
      const side = chance(seed + 0.3) < 0.5 ? -1 : 1
      const up = (band + chance(seed + 0.6)) / BANDS
      const petal = Math.floor(chance(seed + 0.4) * PETALS) + 0.5
      const angle = ((petal + (side * up) / 2) / PETALS) * 2 * Math.PI + this.#turned
      const speed = this.#radius * (0.9 + 1.7 * chance(seed + 0.8) * (0.4 + loud))
      this.#sparks.push({
        x: Math.cos(angle) * this.#radius,
        y: Math.sin(angle) * this.#radius,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        age: 0,
        life: 0.5 + 0.7 * chance(seed + 0.9),
        size: 0.6 + 0.6 * chance(seed + 0.1),
      })
    }
  }

  draw(_: Sound, brush: Brush): void {
    const x = this.#width / 2
    const y = this.#height / 2
    const gap = this.#gap
    const size = this.#radius * (1 + this.#swell)
    for (let dot = 0; dot < this.#angle.length; dot++) {
      const far = this.#far[dot] ?? 0
      const loud = this.#at(far, this.#band[dot] ?? 0)
      let push = 0
      for (const { age, strength } of this.#waves) {
        const away = (far - age * 2.6) * 5
        push += strength * Math.exp(-away * away)
      }
      const out = far * size + loud * gap * 1.5 * far + push * gap * 0.7
      const angle = (this.#angle[dot] ?? 0) + this.#turned
      // Fuller in the middle, so that it looks round and not flat.
      const rest = 0.15 + 0.07 * (1 - far * far)
      const light = this.#glow.at(dot, clamp(Math.max(loud, push * 0.55)))
      const wide = gap * Math.min(0.5, rest + 0.35 * light)
      brush.dot(
        x + Math.cos(angle) * out,
        y + Math.sin(angle) * out,
        wide,
        0.34 + 0.62 * light,
        light * 1.5,
      )
    }
    this.#outside(x, y, brush)
  }

  /** What has left the body: rings of beats, and sparks. */
  #outside(x: number, y: number, brush: Brush): void {
    const gap = this.#gap
    const dots = Math.round((2 * Math.PI * this.#radius) / gap / 1.5)
    for (const { age, strength } of this.#waves) {
      const far = age * 2.6
      if (far < 1.04) continue
      const left = clamp(1 - (far - 1) / 1.35)
      for (let i = 0; i < dots; i++) {
        const angle = (i / dots) * 2 * Math.PI
        const out = this.#radius * (1 + (far - 1) * 0.62)
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        brush.dot(x + cos * out, y + sin * out, gap * 0.34 * left, strength * left, 1)
        const inner = out - gap * 1.3
        brush.dot(x + cos * inner, y + sin * inner, gap * 0.2 * left, strength * left * 0.6, 1)
      }
    }
    for (const { x: atX, y: atY, dx, dy, age, life, size } of this.#sparks) {
      const left = 1 - age / life
      for (let i = 0; i < 5; i++) {
        const back = i * 0.018
        brush.dot(
          x + atX - dx * back,
          y + atY - dy * back,
          gap * 0.26 * size * (1 - i * 0.15),
          left * (1 - i / 5),
          1,
        )
      }
    }
  }

  gauge(level: number, brush: Brush): void {
    const x = this.#width / 2
    const y = this.#height / 2
    const gap = this.#gap
    for (let dot = 0; dot < this.#angle.length; dot++) {
      const far = this.#far[dot] ?? 0
      const angle = this.#angle[dot] ?? 0
      const on = clamp((level * 1.08 - far) * 8 + 0.5) * (level > 0 ? 1 : 0)
      brush.dot(
        x + Math.cos(angle) * far * this.#radius,
        y + Math.sin(angle) * far * this.#radius,
        gap * (0.15 + 0.07 * (1 - far * far) + 0.18 * on),
        0.34 + 0.55 * on,
        on,
      )
    }
  }

  #at(far: number, band: number): number {
    const ago = far * (STEPS - 2)
    const step = Math.floor(ago)
    const row = ((this.#now - step + STEPS) % STEPS) * BANDS
    const before = ((this.#now - step - 1 + STEPS) % STEPS) * BANDS
    const at = band * (BANDS - 1)
    const low = Math.floor(at)
    const share = at - low
    const from =
      (this.#past[row + low] ?? 0) * (1 - share) + (this.#past[row + low + 1] ?? 0) * share
    const to =
      (this.#past[before + low] ?? 0) * (1 - share) + (this.#past[before + low + 1] ?? 0) * share
    const drum = this.#drum[row / BANDS] ?? 0
    return Math.max(from + (to - from) * (ago - step), drum * drum * 0.75)
  }
}
