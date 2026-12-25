import { type Pen, Pointer, type Scene, type Spot } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'

export interface SeaLook {
  waves: number
  speed: number
  moon: boolean
  boat: boolean
  light: Tone
}

/** Waves that go over the water: length, height, direction and pace. A unit is the way to its edge. */
const WAVES = [
  { long: 2.3, high: 0.105, toX: 0.34, toZ: -0.94, pace: 0.74, phase: 0 },
  { long: 1.31, high: 0.058, toX: -0.58, toZ: -0.81, pace: 0.92, phase: 1.7 },
  { long: 0.83, high: 0.034, toX: 0.86, toZ: -0.5, pace: 1.2, phase: 4.1 },
  { long: 0.47, high: 0.016, toX: -0.2, toZ: -0.98, pace: 1.55, phase: 2.2 },
].map(({ long, high, toX, toZ, pace, phase }) => ({
  high,
  long,
  x: (toX * 2 * Math.PI) / long,
  z: (toZ * 2 * Math.PI) / long,
  pace: (pace * 2 * Math.PI) / long,
  phase,
}))
const HIGHEST = 0.2

/** Rings on the water, and how long and how fast they go. */
const MOST_RINGS = 9
const RING_LIFE = 3.6
const RING_PACE = 0.62

const between = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value))

const INK = 0
const LIGHT = 1
const WATER = 2

interface Ring {
  x: number
  z: number
  age: number
  high: number
}

/** A row of dots across the water, all as far away as each other. */
interface Row {
  z: number
  /** Pixels of one unit there. */
  scale: number
  /** Units between two dots. */
  gap: number
  /** How much of each wave can still be drawn. Short ones would only flicker far away. */
  share: number[]
}

/** The sea at night, seen from a low cliff. Waves hide what is behind them. */
export class Sea implements Scene {
  tones: readonly Tone[] = ['ink', 'var(--dz-wave-light)', 'var(--dz-wave-water)']
  readonly pointer = new Pointer()
  /** From 0 to 1, how much of a dot may be there: less behind words. */
  loud: ((x: number, y: number) => number) | null = null
  #look: SeaLook = {
    waves: 1,
    speed: 1,
    moon: true,
    boat: true,
    light: 'var(--dz-wave-light)',
  }
  #width = 0
  #height = 0
  #horizon = 0
  #time = 40
  #rows: Row[] = []
  #rings: Ring[] = []
  /** The highest that has been drawn, for every second pixel across. What is lower is hidden. */
  #crest = new Float32Array(0)
  #boat = { x: -0.12, z: 2.6, goalX: 0.35, goalZ: 3, speed: 0, way: 1, tilt: 0, y: 0, wake: 0 }
  #stroke: Spot | null = null

  show(look: SeaLook): void {
    if (look.light !== this.#look.light) this.tones = ['ink', look.light, 'var(--dz-wave-water)']
    this.#look = look
  }

  fit(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.#horizon = height * 0.44
    this.#crest = new Float32Array((width >> 1) + 2)
    this.#rows = []
    this.#boat.y = this.#swell(this.#boat.x, this.#boat.z)
    const deep = height - this.#horizon
    // From the front to the back, closer and closer. The first are below the edge, for the troughs.
    let y = deep * 1.36
    const front = Math.max(7.5, Math.min(12, width / 90))
    while (y > 3) {
      const z = deep / y
      const near = Math.min(1, y / deep)
      const step = 3.3 + (front * 0.72 - 3.3) * near ** 0.8
      const spread = (step * z * z) / deep
      this.#rows.push({
        z,
        scale: y,
        gap: (4.4 + (front - 4.4) * near ** 0.8) / y,
        share: WAVES.map(({ long }) => smooth(long / spread / 3.4 - 0.55)),
      })
      y -= step
    }
  }

  /** A place on the water below a place on the screen, or `null` in the sky. */
  #water({ x, y }: Spot): { x: number; z: number } | null {
    const down = y - this.#horizon
    if (down < 6) return null
    const z = (this.#height - this.#horizon) / down
    return { x: ((x - this.#width / 2) * z) / (this.#height - this.#horizon), z }
  }

  /** Something falls into the water, and the boat goes to see. */
  press(at: Spot): void {
    const place = this.#water(at)
    if (!place) return
    this.#ring(place.x, place.z, 0.075)
    this.#boat.goalX = place.x
    this.#boat.goalZ = between(place.z, 1.25, 7)
  }

  #ring(x: number, z: number, high: number): void {
    this.#rings.push({ x, z, age: 0, high })
    if (this.#rings.length > MOST_RINGS) this.#rings.shift()
  }

  step(dt: number, motion: Motion): boolean {
    const { speed, boat } = this.#look
    const follows = this.pointer.step(dt, motion === 'off')
    const lively = motion === 'lively' && speed > 0
    if (motion === 'off') this.#rings = []
    if (!lively && this.#rings.length === 0) return follows
    // In calm the water stands, and only what somebody touches moves.
    const goes = lively ? dt * speed : 0
    this.#time += goes
    for (const ring of this.#rings) ring.age += dt
    this.#rings = this.#rings.filter(({ age }) => age < RING_LIFE)
    if (lively) {
      this.#follow()
      if (boat) this.#sail(goes)
    }
    return true
  }

  /** A hand that goes over the water leaves small rings. */
  #follow(): void {
    const { x, y, there } = this.pointer
    if (!there) {
      this.#stroke = null
      return
    }
    const last = this.#stroke
    if (last && Math.hypot(x - last.x, y - last.y) < 46) return
    const place = this.#water({ x, y })
    if (place && last) this.#ring(place.x, place.z, 0.026)
    this.#stroke = { x, y }
  }

  #sail(dt: number): void {
    const boat = this.#boat
    const [byX, byZ] = [boat.goalX - boat.x, boat.goalZ - boat.z]
    const far = Math.hypot(byX, byZ)
    if (far < 0.12) {
      // It is never there for long.
      const half = (this.#width / (this.#height - this.#horizon)) * 0.5
      const seed = noise(this.#time * 3.7)
      boat.goalZ = 1.9 + 2.6 * noise(this.#time * 1.9)
      boat.goalX = (seed - 0.5) * 1.5 * half * boat.goalZ
    }
    const wish = 0.16 * smooth(far * 1.6) + 0.02
    boat.speed += (wish - boat.speed) * (1 - Math.exp(-dt * 0.9))
    if (far > 0.001) {
      boat.x += (byX / far) * boat.speed * dt
      boat.z += (byZ / far) * boat.speed * dt
    }
    if (Math.abs(byX) > 0.08) boat.way += (Math.sign(byX) - boat.way) * (1 - Math.exp(-dt * 1.6))
    const level = this.#swell(boat.x, boat.z)
    const lean = this.#level(boat.x + 0.09, boat.z, null) - this.#level(boat.x - 0.09, boat.z, null)
    // It has weight, and follows the water a little later.
    boat.y += (level - boat.y) * (1 - Math.exp(-dt * 5))
    boat.tilt += (Math.atan(lean / 0.18) * 0.85 - boat.tilt) * (1 - Math.exp(-dt * 3.4))
    boat.wake += dt * boat.speed
    if (boat.wake > 0.1) {
      boat.wake = 0
      this.#ring(boat.x - boat.way * 0.1, boat.z, 0.012)
    }
  }

  /** How high the water is at a place, in units. */
  #level(x: number, z: number, share: readonly number[] | null): number {
    const time = this.#time
    let high = 0
    for (let i = 0; i < WAVES.length; i++) {
      const wave = WAVES[i]
      const part = share ? (share[i] ?? 0) : 1
      if (!wave || part === 0) continue
      const sine = Math.sin(x * wave.x + z * wave.z + time * wave.pace + wave.phase)
      // Sharp above and round below, as water is.
      high += wave.high * part * (sine + 0.32 * sine * sine - 0.16)
    }
    high *= this.#look.waves
    for (const { x: atX, z: atZ, age, high: most } of this.#rings) {
      const front = age * RING_PACE
      const dx = x - atX
      const dz = z - atZ
      if (Math.abs(dx) > front + 0.2 || Math.abs(dz) > front + 0.2) continue
      const behind = front - Math.sqrt(dx * dx + dz * dz)
      if (behind < -0.12 || behind > 0.7) continue
      const fade = Math.exp(-behind * 4) * (1 - age / RING_LIFE) * smooth((behind + 0.12) * 8)
      high += most * fade * Math.cos(behind * 21)
    }
    return high
  }

  /** Where a boat floats: on the water below it and just before it, or a crest would hide it. */
  #swell(x: number, z: number): number {
    return Math.max(this.#level(x, z, null), this.#level(x, z - 0.12, null) - 0.03)
  }

  draw(pen: Pen): void {
    const [width, height] = [this.#width, this.#height]
    if (width === 0) return
    const { moon, boat, waves } = this.#look
    this.#sky(pen)
    const crest = this.#crest
    crest.fill(height + 40)
    const middle = width / 2
    const moonX = width * 0.71
    let sails = boat
    const loud = this.loud
    const time = this.#time
    for (let r = 0; r < this.#rows.length; r++) {
      const row = this.#rows[r]
      if (!row) continue
      const { z, scale, gap, share: parts } = row
      if (sails && z > this.#boat.z) {
        this.#float(pen)
        sails = false
      }
      const half = middle / scale
      const first = Math.ceil(-half / gap) - 1
      const last = Math.floor(half / gap) + 1
      const size = 0.72 + 1.18 * Math.min(1, scale / (height - this.#horizon)) ** 0.9
      // Dots that touch each other are no dots any more.
      const most = gap * scale * 0.29
      const far = smooth((scale - 6) / 62)
      let [beforeX, beforeY] = [-1, 0]
      for (let i = first; i <= last; i++) {
        const x = (i + (r % 2) / 2) * gap
        const high = this.#level(x, z, parts)
        const sx = middle + x * scale
        const sy = this.#horizon + scale * (1 - high)
        const column = Math.max(0, Math.min(crest.length - 1, sx >> 1))
        const hidden = sy > (crest[column] ?? 0) - 0.6
        // The row is a line between its dots, and hides what comes behind it.
        if (beforeX >= 0 || i > first) {
          const from = Math.max(0, beforeX >> 1)
          for (let c = from; c <= column; c++) {
            const share = column === from ? 1 : (c - from) / (column - from)
            const y = beforeY + (sy - beforeY) * share
            if (y < (crest[c] ?? 0)) crest[c] = y
          }
        }
        ;[beforeX, beforeY] = [Math.max(0, sx), sy]
        if (hidden || sx < -4 || sx > width + 4 || sy > height + 4) continue
        // The side that looks at us is dark, and the light is on the crests.
        const up = between(high / (HIGHEST * Math.max(0.35, waves)) / 2 + 0.5, 0, 1)
        const slope = (high - this.#level(x, z + 0.07, parts)) / 0.07
        // Far away there are no waves to see, only long pieces of light.
        const glimmer =
          far < 1
            ? smooth(
                Math.sin(sx * 0.021 + r * 2.3 + Math.sin(r * 1.3 + time * 0.5) * 2.2) * 1.5 - 0.35,
              )
            : 0
        const lit = between(
          (up * 0.75 + slope * 0.55) * (0.45 + 0.55 * far) + glimmer * 0.6 * (1 - far),
          0,
          1,
        )
        let tone = lit > 0.62 ? INK : WATER
        let strong = 0.16 + 0.8 * lit ** 1.5
        let large = size * (0.62 + 0.62 * lit)
        if (moon) {
          // The path of the moon is broken into pieces by every wave.
          const wide = Math.min(12 + scale * 0.25, 20 + width * 0.09)
          const off = (sx - moonX) / wide
          const glint = Math.exp(-off * off * 0.9) * smooth(0.62 + slope * 2.1 + (1 - far) * 0.3)
          if (glint > 0.1 + 0.3 * noise(i * 7.3 + r * 13.7)) {
            tone = LIGHT
            strong = Math.max(strong, 0.45 + 0.6 * glint)
            large *= 1 + 0.34 * glint
          }
        }
        const much = loud ? loud(sx, sy) : 1
        pen.dot(sx, sy, Math.min(large, most), strong * (0.5 + 0.5 * far) * much, tone)
      }
    }
  }

  #sky(pen: Pen): void {
    const [width, horizon] = [this.#width, this.#horizon]
    const loud = this.loud
    const stars = Math.round((width * horizon) / 5200)
    for (let i = 0; i < stars; i++) {
      const x = noise(i * 3.1 + 1) * width
      const y = noise(i * 5.7 + 2) ** 1.25 * horizon * 0.9
      const twinkle = 0.55 + 0.45 * Math.sin(this.#time * (0.5 + noise(i)) + i * 2.4)
      const bright = noise(i * 9.3)
      pen.dot(
        x,
        y,
        0.6 + 0.75 * bright ** 3,
        (0.22 + 0.5 * bright) * twinkle * (loud ? loud(x, y) : 1),
        INK,
      )
    }
    if (!this.#look.moon) return
    const radius = Math.max(16, Math.min(52, this.#height * 0.085, width * 0.082))
    const [atX, atY] = [width * 0.71, horizon - radius * 1.45]
    const count = Math.round((radius / 3.9) ** 2 * 3.1)
    for (let i = 0; i < count; i++) {
      const out = Math.sqrt((i + 0.5) / count)
      const angle = i * 2.399963
      const x = atX + Math.cos(angle) * out * radius
      const y = atY + Math.sin(angle) * out * radius
      // Three seas on the moon.
      const dark = Math.max(
        smooth(1.25 - Math.hypot(x - atX + radius * 0.3, y - atY + radius * 0.28) / (radius * 0.3)),
        smooth(
          1.25 - Math.hypot(x - atX - radius * 0.24, y - atY - radius * 0.1) / (radius * 0.25),
        ),
        smooth(
          1.25 - Math.hypot(x - atX + radius * 0.2, y - atY - radius * 0.46) / (radius * 0.17),
        ),
      )
      pen.dot(
        x,
        y,
        2.1 * (1 - 0.34 * out ** 4) * (1 - 0.24 * dark),
        (0.98 - 0.36 * dark) * (loud ? loud(x, y) : 1),
        LIGHT,
      )
    }
  }

  /** A paper boat. Its dots go in rows, and turn with it. */
  #float(pen: Pen): void {
    const { x, z, y, tilt, way } = this.#boat
    const scale = (this.#height - this.#horizon) / z
    const size = Math.max(20, Math.min(76, scale * 0.32))
    const [atX, atY] = [this.#width / 2 + x * scale, this.#horizon + scale * (1 - y)]
    if (atX < -size * 2 || atX > this.#width + size * 2) return
    const gap = Math.max(2.9, size / 14)
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)]
    const crest = this.#crest
    const side = Math.sign(way) * Math.max(0.3, Math.abs(way))
    const drawn: [number, number][] = []
    const add = (across: number, up: number, large: number, strong: number, tone: number) => {
      const px = across * side
      const sx = atX + px * cos + up * sin
      const sy = atY - up * cos + px * sin
      if (sy > (crest[between(sx >> 1, 0, crest.length - 1)] ?? 0)) return
      pen.dot(sx, sy, large * gap * 0.5, strong, tone)
      drawn.push([sx, sy])
    }
    for (let row = 0; row * gap * 0.88 <= size * 1.5; row++) {
      const up = row * gap * 0.88 - size * 0.14
      const share = up / size
      for (let k = -20; k <= 20; k++) {
        const across = (k + (row % 2) / 2) * gap
        const out = across / size
        // The hull, wider above, with its two ends drawn up.
        if (share < 0.3) {
          const wide = 0.62 + 0.5 * (share + 0.14)
          if (Math.abs(out) <= wide) add(across, up + Math.abs(out) ** 3 * 9, 0.94, 0.98, INK)
        } else if (share > 0.36) {
          // The large sail, and a small one before it.
          const high = (share - 0.36) / 1.02
          if (out < -0.02 && out > -0.6 * (1 - high) ** 0.8) add(across, up, 0.86, 0.95, LIGHT)
          else if (out > 0.07 && out < 0.44 * (1 - high * 1.32)) add(across, up, 0.78, 0.8, INK)
        }
      }
    }
    // Rows behind it do not shine through.
    for (const [sx, sy] of drawn)
      for (let c = Math.floor((sx - gap) / 2); c <= (sx + gap) / 2; c++)
        if (c >= 0 && c < crest.length && sy - gap * 0.4 < (crest[c] ?? 0))
          crest[c] = sy - gap * 0.4
  }
}
