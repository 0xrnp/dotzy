import type { Track } from './geometry'
import { readSignal, type Signal } from './signal'

/**
 * `lively` keeps what works in motion. `calm` moves only on change or while loading. `off` jumps
 * straight to the result.
 */
export type Motion = 'lively' | 'calm' | 'off'
/**
 * A colour of the theme, or any CSS colour, such as `#3fb950` or `var(--mine)`. A variable is read
 * again when the theme changes.
 */
export type Tone =
  | 'ink'
  | 'accent'
  | 'good'
  | 'hot'
  | 'strain'
  | 'ground'
  /** What works, runs and is finished. The same as `accent` until a theme says otherwise. */
  | 'live'
  | 'busy'
  | 'done'
  /** For telling lines apart, as in a chart. The first one is `accent`. */
  | 'series2'
  | 'series3'
  | 'series4'
  | 'series5'
  | (string & {})

export interface WireLevels {
  /** Share of the wire that is lit, from the start. */
  lit: number
  /** Traffic running along the unlit part. */
  flow: number
  /** 1 when the wire is broken at `options.breakAt`. */
  snap: number
  /** How far the strands have come apart. */
  weave: number
  /** Strength of the lit part. */
  bright: number
}

export interface WireOptions {
  /** 3 means the far end needs it, 2 means one of several, 1 means optional. */
  strands: 1 | 2 | 3
  /** Thickness of the drawn mark, in CSS pixels. */
  weight: number
  /** Where the wire breaks, from 0 to 1. */
  breakAt: number
  /** How far a broken end drops. */
  sag: number
  /** Half the width of the gap in a broken wire. */
  gap: number
  /** Fades both ends, for wires that join two names. */
  taper: boolean
  /** How much the strands spread in the middle. */
  swell: number
  /** Distance between two marks of traffic. */
  every: number
  /** Radius of the light around a running head. 0 hides the head. */
  glow: number
  /** Reach of the sparks when it breaks. 0 hides them. */
  sparks: number
  /** Trouble does not sway. For an error under a field, or beside something to read. */
  still: boolean
}

export const defaultWireOptions: WireOptions = {
  strands: 2,
  weight: 1.75,
  breakAt: 0.5,
  sag: 8,
  gap: 7,
  taper: false,
  swell: 0.7,
  every: 80,
  glow: 16,
  sparks: 0.5,
  still: false,
}

/** After this many seconds a broken wire has stopped swinging. */
export const SETTLED = 1.6

const TRAFFIC_SPEED = 72
const NEAR = 0.004
const REST: WireLevels = { lit: 0, flow: 0, snap: 0, weave: 0, bright: 1 }

export class Wire {
  readonly options: WireOptions
  readonly value: WireLevels = { ...REST }
  readonly target: WireLevels = { ...REST }
  track: Track | null = null
  tone: Tone = 'accent'
  /** Its own colour while nothing is wrong. Damage keeps the colour of damage. */
  color: Tone | undefined
  /** Lit share per second. 0 eases instead. */
  rate = 0
  /** Keeps traffic moving in calm motion. Use for loading only. */
  essential = false
  /** Strength of the running head. */
  head = 0
  /** Position of the traffic, as a share of the wire. */
  phase = 0
  /** Seconds since the wire broke. */
  age = SETTLED
  /** Runs only while the wire may move, so a still wire stays still. */
  clock = 0
  /** The lit part is going out. Its tone stays until it has. */
  #fading = false
  #toneAfter: Tone = 'accent'

  constructor(options: Partial<WireOptions> = {}) {
    this.options = { ...defaultWireOptions, ...options }
  }

  /** The colour of its light. */
  get light(): Tone {
    const damaged = this.tone === 'hot' || this.tone === 'strain'
    return damaged ? this.tone : (this.color ?? this.tone)
  }

  /** The colour of the part without light. What is damaged or open keeps nothing of its own there. */
  get rest(): Tone {
    return this.light === this.color && this.target.snap === 0 ? this.color : 'ink'
  }

  /** Draws a component's signal. */
  show(signal: Signal, value?: number): void {
    const { levels, tone, essential } = readSignal(signal, value)
    this.essential = essential
    // With no reading of its own, the lit part dims where it is, because running backwards
    // would look like undoing. A value of 0 is a reading, so it is drawn at once.
    if (value === undefined && levels.lit === 0 && this.value.lit > 0) {
      this.set({ ...levels, lit: this.value.lit, bright: 0 })
      this.#toneAfter = tone
      this.#fading = true
      return
    }
    this.tone = tone
    if (signal === 'failed') this.options.breakAt = Math.min(0.7, Math.max(0.3, levels.lit))
    this.set(levels)
  }

  set(next: Partial<WireLevels>): void {
    this.#fading = false
    if (next.snap && this.target.snap === 0) this.age = 0
    Object.assign(this.target, next)
  }

  /** Goes to a state without showing the change. */
  jump(next: Partial<WireLevels> = {}): void {
    if (this.#fading) this.#finishFade()
    Object.assign(this.target, next)
    Object.assign(this.value, this.target)
    this.head = 0
    this.age = SETTLED
  }

  #finishFade(): void {
    this.#fading = false
    this.tone = this.#toneAfter
    Object.assign(this.target, { lit: 0, bright: 1 })
    Object.assign(this.value, { lit: 0, bright: 1 })
  }

  /** The lit part has not reached its target. */
  get running(): boolean {
    return Math.abs(this.target.lit - this.value.lit) > NEAR
  }

  /** Advances by `dt` seconds. Returns true while more frames are needed. */
  step(dt: number, motion: Motion): boolean {
    const { value, target } = this
    if (motion === 'off') {
      this.jump()
      return false
    }

    let moving = false
    const ease = 1 - Math.exp(-dt * 9)
    for (const key of ['flow', 'snap', 'weave', 'bright'] as const) {
      const gap = target[key] - value[key]
      if (Math.abs(gap) < NEAR) value[key] = target[key]
      else {
        value[key] += gap * ease
        moving = true
      }
    }

    if (this.#fading && value.bright === 0) this.#finishFade()

    const left = target.lit - value.lit
    const running = this.running
    if (!running) value.lit = target.lit
    else if (this.rate > 0) value.lit += Math.sign(left) * Math.min(Math.abs(left), this.rate * dt)
    else value.lit += left * (1 - Math.exp(-dt * 7))

    this.head += ((running ? 1 : 0) - this.head) * (1 - Math.exp(-dt * (running ? 20 : 8)))
    if (!running && this.head < 0.01) this.head = 0

    if (target.snap > 0 && this.age < SETTLED) {
      this.age += dt
      moving = true
    }

    const rests = this.options.still && value.weave > NEAR
    const mayLoop = this.essential || (motion === 'lively' && !rests)
    const looping = mayLoop && (value.flow > NEAR || value.weave > NEAR)
    if (looping) {
      this.clock += dt
      const pace = 1 - value.weave * (0.6 + 0.3 * Math.sin(this.clock * 3.8))
      this.phase = (this.phase + (pace * TRAFFIC_SPEED * dt) / (this.track?.length || 1)) % 1
    }
    return moving || running || this.head > 0 || looping
  }
}
