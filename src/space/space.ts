import { Turn } from '../dot-globe/turn'
import { type Pen, Pointer, type Scene, type Spot } from '../dot-morph/scene'
import { noise } from '../engine/painters/shared'
import { cssColor } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'

/** The colours of the sky, which `space.css` gives a light and a dark side. */
export const GOLD = 'var(--dz-space-gold)'
export const BLUE = 'var(--dz-space-blue)'
export const VIOLET = 'var(--dz-space-violet)'
export const GREEN = 'var(--dz-space-green)'
export const ROSE = 'var(--dz-space-rose)'

const FIRE = [1, 2, 3, 4, 5].map((heat) => `var(--dz-space-fire-${heat})`)
/** Five steps from dim to hot: those of fire, or of one colour, for a light and a dark page. */
export function heatOf(color: Tone | undefined): readonly Tone[] {
  if (color === undefined) return FIRE
  const own = cssColor(color)
  return [
    `color-mix(in oklab, ${own} 45%, var(--dz-ground))`,
    `color-mix(in oklab, ${own} 75%, var(--dz-ground))`,
    own,
    `color-mix(in oklab, ${own} 65%, var(--dz-ink))`,
    `color-mix(in oklab, ${own} 25%, var(--dz-ink))`,
  ]
}

/** What the frame around a picture of space needs to know of it. */
export interface Sight extends Scene {
  readonly turn: Turn
  readonly pointer: Pointer
  /** Pixels for a turn of one radian. */
  readonly radius: number
  /** Somebody pressed here, or a key when there is no place. */
  press(at: Spot | null): void
}

/** Something in three dimensions that is turned by hand. */
export abstract class Space implements Sight {
  tones: readonly Tone[] = []
  readonly turn: Turn
  readonly pointer = new Pointer()
  /** Of a picture in a page from a server, which is text, about half of the dots are drawn. */
  protected readonly still: boolean
  protected width = 0
  protected height = 0
  /** Pixels for a length of one. */
  protected size = 1
  protected time = 0
  protected speed = 1
  /** How far away the one who looks is. */
  protected readonly away: number
  /** Where `see` found the last place: on the screen, how much larger it is, and how near. */
  protected readonly seen = { x: 0, y: 0, near: 1, front: 0 }
  #sinYaw = 0
  #cosYaw = 1
  #sinPitch = 0
  #cosPitch = 1

  constructor(still: boolean, yaw: number, pitch: number, away: number) {
    this.still = still
    this.away = away
    this.turn = new Turn(yaw, pitch, [-1.4, 1.4])
  }

  get radius(): number {
    return this.size
  }

  protected paint(tones: readonly Tone[]): void {
    if (tones.some((tone, i) => tone !== this.tones[i])) this.tones = tones
  }

  fit(width: number, height: number): void {
    this.width = width
    this.height = height
    this.size = Math.min(width * 0.42, height * 0.46)
  }

  abstract press(at: Spot | null): void
  /** Time goes on. */
  protected abstract move(dt: number): void
  /** Comes to rest where it would have ended. */
  protected abstract settle(): void
  abstract draw(pen: Pen): void

  step(dt: number, motion: Motion): boolean {
    const turning = this.turn.step(dt, motion)
    const pointing = this.pointer.step(dt, motion === 'off')
    if (motion !== 'lively') {
      this.settle()
      return turning || pointing
    }
    this.time += dt * this.speed
    this.move(dt * this.speed)
    return true
  }

  /** Called before a frame is drawn. */
  protected aim(): void {
    this.#sinYaw = Math.sin(this.turn.yaw)
    this.#cosYaw = Math.cos(this.turn.yaw)
    this.#sinPitch = Math.sin(this.turn.pitch)
    this.#cosPitch = Math.cos(this.turn.pitch)
  }

  /** Where a place is seen: `x` to the right, `y` up and `z` towards the one who looks. */
  protected see(x: number, y: number, z: number) {
    const across = x * this.#cosYaw - z * this.#sinYaw
    const along = x * this.#sinYaw + z * this.#cosYaw
    const up = y * this.#cosPitch - along * this.#sinPitch
    const front = y * this.#sinPitch + along * this.#cosPitch
    const near = this.away / Math.max(0.3, this.away - front)
    const seen = this.seen
    seen.x = this.width / 2 + across * near * this.size
    seen.y = this.height / 2 - up * near * this.size
    seen.near = near
    seen.front = front
    return seen
  }

  /** Dots grow with the picture, but by less. */
  protected get grain(): number {
    return Math.min(1.5, Math.max(0.65, Math.sqrt(this.size / 230)))
  }

  /** Small stars far behind it, which turn with it a little. */
  protected sky(pen: Pen, tone: number, strength = 1): void {
    const count = Math.min(260, Math.round((this.width * this.height) / 1500))
    for (let i = 0; i < count; i++) {
      const across = (noise(i * 1.9) - this.turn.yaw * 0.06 + 99) % 1
      const down = (noise(i * 4.3) + this.turn.pitch * 0.08 + 9) % 1
      const beat = 0.8 + 0.2 * Math.sin(this.time * (0.6 + (i % 7) * 0.1) + i)
      const light = (0.25 + 0.4 * noise(i * 7.7)) * beat * strength
      pen.dot(across * this.width, down * this.height, i % 17 ? 0.5 : 0.95, light, tone)
    }
  }
}

/** Places that are spread evenly over a ball, one after another as x, y and z. */
export function evenBall(count: number): Float32Array {
  const places = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2
    const flat = Math.sqrt(1 - y * y)
    places.set([Math.cos(i * 2.39996) * flat, y, Math.sin(i * 2.39996) * flat], i * 3)
  }
  return places
}
