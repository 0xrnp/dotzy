import type { Pen, Spot } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Tone } from '../engine/wire'
import { BLUE, evenBall, GOLD, GREEN, ROSE, Space, VIOLET } from '../space/space'

interface Mass {
  x: number
  z: number
  vx: number
  vz: number
  mass: number
  tone: number
  trail: { x: number; z: number }[]
}
interface Wave {
  x: number
  z: number
  age: number
  strength: number
}

const EDGE = 1.52
/** Every sixth row is a line. */
const LINE = 6
const ROWS = 66
/** What the sun pulls with. */
const PULL = 0.32
const MOST = 8
/** Further out than this, one has left. */
const LOST = 2.6
const TRAIL = 100
/** How high the sheet lies, so that the dent in it has room. */
const LIFT = 0.46

const DENT = 1
const SUN = 2
const PLANETS = 3
const KINDS = 4

export interface SheetLook {
  speed: number
  planets: number
  color: Tone | undefined
  onMeet: (() => void) | undefined
}

/** Space as a sheet that heavy things press down, so that others roll around them. */
export class SpaceSheet extends Space {
  #look: SheetLook | null = null
  readonly #sun: Mass = { x: 0, z: 0, vx: 0, vz: 0, mass: 1, tone: SUN, trail: [] }
  #planets: Mass[] = []
  #waves: Wave[] = []
  #made = 0
  #pointed = { x: 0, z: 0 }
  readonly #ball: Float32Array
  readonly #small: Float32Array

  constructor(still = false) {
    super(still, 0.6, 0.66, 5)
    this.#ball = evenBall(still ? 260 : 620)
    this.#small = evenBall(still ? 60 : 170)
  }

  show(look: SheetLook): void {
    const first = this.#look === null
    this.#look = look
    this.speed = look.speed
    const sun = look.color ?? GOLD
    this.paint(['ink', sun, sun, BLUE, ROSE, GREEN, VIOLET])
    if (first) for (let i = 0; i < Math.min(MOST, look.planets); i++) this.#add()
  }

  /** Puts one where there is room, or at a place, in an orbit that is nearly round. */
  #add(at?: { x: number; z: number }): void {
    const n = this.#made++
    const far = 0.55 + ((n * 0.37) % 0.5)
    const { x, z } = at ?? { x: Math.cos(n * 2.4) * far, z: Math.sin(n * 2.4) * far }
    const out = Math.max(0.2, Math.hypot(x, z))
    const speed = Math.sqrt(PULL / out) * 0.94
    this.#planets.push({
      x,
      z,
      vx: (-z / out) * speed,
      vz: (x / out) * speed,
      mass: 0.1 + 0.16 * noise(n * 4.1 + 2),
      tone: PLANETS + (n % KINDS),
      trail: [],
    })
    if (this.#planets.length > MOST) this.#planets.shift()
  }

  /** The place on the sheet that is seen here, as if the sheet were flat. */
  #under({ x, y }: Spot): { x: number; z: number } {
    const { yaw, pitch } = this.turn
    const lean = Math.abs(pitch) < 0.15 ? 0.15 : pitch
    const [sin, cos] = [Math.sin(lean), Math.cos(lean)]
    const [across, down] = [(x - this.width / 2) / this.size, (y - this.height / 2) / this.size]
    const along = (down * this.away) / (this.away * sin + down * cos)
    const wide = (across * (this.away - along * cos)) / this.away
    return {
      x: wide * Math.cos(yaw) + along * Math.sin(yaw),
      z: along * Math.cos(yaw) - wide * Math.sin(yaw),
    }
  }

  press(at: Spot | null): void {
    if (!at) {
      this.#add()
      return
    }
    const place = this.#under(at)
    if (Math.hypot(place.x, place.z) > EDGE) return
    this.#add(place)
    this.#waves.push({ ...place, age: 0, strength: 0.5 })
  }

  protected settle(): void {
    this.#waves = []
  }

  protected move(dt: number): void {
    for (const wave of this.#waves) wave.age += dt
    this.#waves = this.#waves.filter(({ age }) => age < 5)
    // In small steps, or one that passes close would be thrown out.
    const steps = Math.max(1, Math.ceil(dt / 0.006))
    for (let i = 0; i < steps; i++) this.#roll(dt / steps)
    for (const planet of [...this.#planets]) {
      planet.trail.unshift({ x: planet.x, z: planet.z })
      if (planet.trail.length > TRAIL) planet.trail.pop()
      this.#meet(planet)
    }
  }

  #roll(dt: number): void {
    for (const planet of this.#planets) {
      for (const other of [this.#sun, ...this.#planets]) {
        if (other === planet) continue
        const [dx, dz] = [other.x - planet.x, other.z - planet.z]
        const far = dx * dx + dz * dz + 0.006
        const pull = ((other === this.#sun ? PULL : other.mass * 0.05) / far ** 1.5) * dt
        planet.vx += dx * pull
        planet.vz += dz * pull
      }
      planet.vx *= 1 - 0.02 * dt
      planet.vz *= 1 - 0.02 * dt
      planet.x += planet.vx * dt
      planet.z += planet.vz * dt
    }
  }

  /** Two that touch become one, and the sheet shakes. */
  #meet(planet: Mass): void {
    const { x, z, mass } = planet
    const met = [this.#sun, ...this.#planets].find(
      (other) =>
        other !== planet && Math.hypot(other.x - x, other.z - z) < 0.055 + 0.1 * other.mass,
    )
    if (!met && Math.hypot(x, z) < LOST) return
    this.#planets = this.#planets.filter((other) => other !== planet)
    if (!met) return
    this.#waves.push({ x: met.x, z: met.z, age: 0, strength: 1 + mass * 4 })
    if (met !== this.#sun) met.mass = Math.min(0.5, met.mass + mass)
    this.#look?.onMeet?.()
  }

  /** How deep the sheet is pressed down there. */
  #deep(x: number, z: number): number {
    const { mass } = this.#sun
    let y = -(mass * 0.33) / (0.16 + mass * 0.12 + Math.hypot(x, z))
    for (const planet of this.#planets)
      y -=
        (planet.mass * 0.33) / (0.16 + planet.mass * 0.12 + Math.hypot(x - planet.x, z - planet.z))
    const { on } = this.pointer
    if (on > 0.02) y -= (on * 0.04) / (0.16 + Math.hypot(x - this.#pointed.x, z - this.#pointed.z))
    for (const wave of this.#waves) {
      const front = Math.hypot(x - wave.x, z - wave.z) - wave.age * 0.75
      const height = Math.exp(-front * front * 26 - wave.age * 0.5)
      y += wave.strength * 0.06 * Math.sin(front * 26) * height
    }
    return y
  }

  draw(pen: Pen): void {
    this.aim()
    this.#pointed = this.#under(this.pointer)
    this.sky(pen, 0, 0.8)
    const { grain, time } = this
    // Fewer rows on a small picture, or it would be grey instead of dotted.
    const rows = this.still || this.size < 190 ? ROWS - 2 * LINE : ROWS
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= rows; j++) {
        const [x, z] = [(i / rows) * 2 * EDGE - EDGE, (j / rows) * 2 * EDGE - EDGE]
        const far = Math.hypot(x, z)
        const isLine = i % LINE === 0 || j % LINE === 0
        if (far > EDGE || (this.still && !isLine)) continue
        const y = this.#deep(x, z)
        const low = Math.min(1, -y * 0.6)
        const seen = this.see(x, y + LIFT, z)
        const size = (isLine ? 0.95 : 0.55) * (1 + low * 0.7)
        const light = smooth((EDGE - far) * 3) * ((isLine ? 0.5 : 0.26) + low * 0.75)
        // Dot by dot, the dent takes the colour of what lies in it.
        const tone = low > 0.44 + 0.2 * noise(i * 7.1 + j * 3.3) ? DENT : 0
        pen.dot(seen.x, seen.y, grain * seen.near * size, light, tone)
      }
    for (const { trail, tone } of this.#planets)
      for (let i = 2; i < trail.length; i += 2) {
        const { x, z } = trail[i] as { x: number; z: number }
        const seen = this.see(x, this.#deep(x, z) + LIFT + 0.03, z)
        const left = 1 - i / TRAIL
        pen.dot(seen.x, seen.y, grain * (0.3 + left), left * 0.8, tone)
      }
    for (const body of [this.#sun, ...this.#planets]) {
      const isSun = body === this.#sun
      const size = isSun ? 0.115 : 0.03 + body.mass * 0.11
      const high = this.#deep(body.x, body.z) + LIFT + size * 0.9
      const ball = isSun ? this.#ball : this.#small
      const [sin, cos] = [Math.sin(time * 0.5), Math.cos(time * 0.5)]
      for (let i = 0; i < ball.length; i += 3) {
        const [a, y, b] = [ball[i] ?? 0, ball[i + 1] ?? 0, ball[i + 2] ?? 0]
        const seen = this.see(
          body.x + (a * cos - b * sin) * size,
          high + y * size,
          body.z + (a * sin + b * cos) * size,
        )
        const light = isSun ? 0.8 + 0.2 * Math.sin(time * 2 + i) : 0.85
        pen.dot(seen.x, seen.y, grain * seen.near * (isSun ? 1.15 : 0.9), light, body.tone)
      }
    }
  }
}
