import { Turn } from '../dot-globe/turn'
import { type Pen, Pointer, type Spot, within } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { BLUE, heatOf, type Sight } from '../space/space'
import { SHADOW, seenAt } from './light'
import { drawStar, moveStar, type Thrown, throwAt } from './star'

const FIRST = { yaw: 0.4, pitch: 0.17 }
const LIMITS = [-1.35, 1.35] as const
/** The whole picture leans to one side. */
const [SIN_ROLL, COS_ROLL] = [-0.259, 0.966]

/** Where the ring of gas ends. Closer than three radii nothing can stay in orbit. */
const INNER = 2.75
const OUTER = 9.6
const REACH = OUTER / INNER
/** Seconds that gas takes to fall from the outer edge to the inner one. */
const FALL = 80
/** Radians a second at a distance of one, and by Kepler less further out. */
const RUN = 2.5
const MOST_SPEED = 10
/** Gas is drawn out into threads. All dots of one keep their places, so it never frays. */
const THREAD = 16
const MOST_THREADS = 620
const STILL_THREADS = 300
/** Pixels of the box for one thread. */
const ROOM = 560

const SKY = 3400
/** How far away the camera is, in radii of the shadow, and how wide it sees the ring of starlight. */
const AWAY = 9.23
const LENS = 2.66 / SHADOW

const JET = 150
const MOST_THROWN = 6

/** Colours from the coolest gas to the hottest. */
const HEATS = 5
const STAR = HEATS
const INK = HEATS + 1
const JETS = HEATS + 2

export interface HoleLook {
  speed: number
  sky: boolean
  color?: Tone | undefined
  /** Told when a star has gone in. */
  onSwallow?: (() => void) | undefined
}

interface Seen extends Spot {
  /** From the middle, in radii of the hole. */
  far: number
  /** How much larger its light has become on the way. */
  wide: number
}

const EACH = 6
const LAG = 0
const WIDE = 1
const HIGH = 2
const SIZE = 3
const SEED = 4
const LANE = 5

/** What is known of each dot of gas: the same on every page. */
const gas = (() => {
  const dots = new Float32Array(MOST_THREADS * THREAD * EACH)
  for (let i = 0; i < MOST_THREADS * THREAD; i++) {
    const thread = Math.floor(i / THREAD)
    const place = (i % THREAD) / (THREAD - 1)
    const long = 0.18 + 0.85 * noise(thread * 5.3) ** 2
    const at = i * EACH
    dots[at + LAG] = -place * long + (noise(i * 2.3) - 0.5) * 0.03
    dots[at + WIDE] =
      1 + place * long * 0.07 + (noise(i * 3.7) - 0.5) * 0.03 * (0.3 + noise(thread * 8.9))
    dots[at + HIGH] = (noise(i * 4.9) - 0.5) * 0.1
    dots[at + SIZE] = (0.62 + 0.5 * noise(i * 6.1)) * (1 - 0.55 * place)
    dots[at + SEED] = noise(i * 9.7)
    dots[at + LANE] = noise(thread * 12.1)
  }
  return dots
})()

/** Stars all around: a direction, how bright and how large. Two in three are in a faint band. */
const sky = (() => {
  const stars = new Float32Array(SKY * 5)
  for (let i = 0; i < SKY; i++) {
    const inBand = i % 3 > 0
    const bell = noise(i * 1.13) + noise(i * 2.71) + noise(i * 4.37) - 1.5
    const high = Math.min(1, Math.max(-1, inBand ? bell * 0.3 : noise(i * 1.7) * 2 - 1))
    const flat = Math.sqrt(1 - high * high)
    const angle = noise(i * 3.1) * Math.PI * 2
    const z = Math.sin(angle) * flat
    const bright = noise(i * 7.7)
    stars.set(
      [
        Math.cos(angle) * flat,
        high * 0.82 - z * 0.57,
        high * 0.57 + z * 0.82,
        0.25 + 0.6 * bright,
        inBand ? 0.42 : bright > 0.93 ? 1 : 0.6,
      ],
      i * 5,
    )
  }
  return stars
})()

/**
 * A black hole with a ring of gas around it. Every dot goes around and slowly in, and is drawn where
 * its light arrives after the hole has bent it: over the top, underneath, or twice.
 */
export class Hole implements Sight {
  tones: readonly Tone[] = []
  readonly turn = new Turn(FIRST.yaw, FIRST.pitch, LIMITS)
  readonly pointer = new Pointer()
  #look: HoleLook = { speed: 1, sky: true }
  #width = 0
  #height = 0
  #time = 20
  #pace = 1
  #flare = 0
  #jet = 0
  /** How far out the light of the last meal has come. */
  #wave = 99
  #thrown: Thrown[] = []
  readonly #most: number
  readonly #seen: Seen = { x: 0, y: 0, far: 0, wide: 1 }

  /** A picture in a page from a server is text, so it gets fewer dots. */
  constructor(still = false) {
    this.#most = still ? STILL_THREADS : MOST_THREADS
  }

  show(look: HoleLook): void {
    this.#look = look
    const tones = [...heatOf(look.color), BLUE, 'ink', BLUE]
    if (tones.some((tone, i) => tone !== this.tones[i])) this.tones = tones
  }

  fit(width: number, height: number): void {
    this.#width = width
    this.#height = height
  }

  /** The pixels of one radius of the hole. */
  get #unit(): number {
    return Math.min(this.#width * 0.0505, this.#height * 0.078)
  }

  /** Pixels for a turn of one radian. */
  get radius(): number {
    return this.#unit * SHADOW * 1.6
  }

  /** Throws a star at it, unless there are enough already. */
  press(at: Spot | null): void {
    if (this.#thrown.length >= MOST_THROWN) return
    const { x, y } = at ?? { x: this.#width * 0.12, y: this.#height * 0.2 }
    const radius = this.#unit * SHADOW
    this.#thrown.push(
      throwAt({ x: (x - this.#width / 2) / radius, y: (y - this.#height / 2) / radius }),
    )
  }

  step(dt: number, motion: Motion): boolean {
    const turning = this.turn.step(dt, motion)
    const pointing = this.pointer.step(dt, motion === 'off')
    if (motion !== 'lively') {
      // What was falling is not left hanging there.
      for (const _ of this.#thrown.splice(0)) this.#look.onSwallow?.()
      this.#flare = 0
      this.#jet = 0
      this.#wave = 99
      return turning || pointing
    }
    const wanted = within(this.#look.speed, 0, MOST_SPEED, 1)
    this.#pace += (wanted - this.#pace) * (1 - Math.exp(-dt * 2.5))
    this.#time += dt * this.#pace
    for (const star of [...this.#thrown]) {
      const gone = moveStar(star, dt)
      this.#flare = Math.min(1, this.#flare + gone * 0.8)
      this.#jet = Math.min(1, this.#jet + gone * 0.9)
      if (star.bits.length > 0) continue
      this.#thrown.splice(this.#thrown.indexOf(star), 1)
      this.#wave = INNER
      this.#look.onSwallow?.()
    }
    this.#flare *= Math.exp(-dt * 0.8)
    this.#jet *= Math.exp(-dt * 0.4)
    if (this.#wave < 99) this.#wave += dt * 3.2
    const settled = this.#jet < 0.01 && this.#flare < 0.01 && this.#wave > OUTER * 1.4
    const stands = wanted === 0 && Math.abs(this.#pace) < 0.01
    return turning || pointing || !stands || !settled || this.#thrown.length > 0
  }

  /**
   * Where something is seen, from the middle of the picture. `behind` is the light that went around
   * the hole the other way. False when none arrives.
   */
  #arrive(across: number, high: number, along: number, behind: boolean, sin: number, cos: number) {
    const seen = this.#seen
    const far = Math.sqrt(across * across + high * high + along * along)
    const up = high * cos - along * sin
    const flat = Math.sqrt(across * across + up * up) || 1e-6
    const angle = Math.atan2(flat, along * cos + high * sin)
    seen.far = seenAt(behind ? Math.PI * 2 - angle : angle, 1 / far)
    seen.wide = Math.min(1.5, Math.max(1, Math.sqrt(seen.far / flat)))
    const share = (behind ? -seen.far : seen.far) / flat
    const [x, y] = [across * share, -up * share]
    seen.x = x * COS_ROLL - y * SIN_ROLL
    seen.y = x * SIN_ROLL + y * COS_ROLL
    return x
  }

  draw(pen: Pen): void {
    const unit = this.#unit
    const [middleX, middleY] = [this.#width / 2, this.#height / 2]
    const time = this.#time
    // It nods a little by itself.
    const pitch = this.turn.pitch + Math.sin(time * 0.21) * 0.035
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)]
    const seen = this.#seen
    if (this.#look.sky) this.#sky(pen, unit * SHADOW, pitch)

    const grain = Math.min(1.7, Math.max(0.56, Math.sqrt(unit / 46)))
    const threads = Math.min(
      this.#most,
      Math.max(300, Math.round((this.#width * this.#height) / ROOM)),
    )
    const { x: atX, y: atY, on } = this.pointer
    const steep = REACH ** -1.5
    const turns = (FALL * RUN * INNER ** -1.5 * steep) / (1.5 * Math.log(REACH))
    for (let thread = 0; thread < threads; thread++) {
      const way = (noise(thread * 1.9) + time / FALL) % 1
      const middle = INNER * REACH ** (1 - way)
      // The sum of all speeds that it had on its way in.
      const start = noise(thread * 7.3) * Math.PI * 2 - this.turn.yaw
      const turned = start + turns * (REACH ** (1.5 * way) - 1)
      const age = smooth(way * 9) * smooth((1 - way) * 12)
      for (let i = thread * THREAD * EACH, end = i + THREAD * EACH; i < end; i += EACH) {
        const far = Math.max(INNER * 0.96, middle * (gas[i + WIDE] ?? 1))
        const angle = turned + (gas[i + LAG] ?? 0)
        const across = Math.sin(angle) * far
        const along = Math.cos(angle) * far
        const high = (gas[i + HIGH] ?? 0) * (far / 5)
        const seed = gas[i + SEED] ?? 0
        const slow = Math.sqrt(1 - 1.5 / far)
        const orbit = Math.sqrt(0.5 / far ** 3) * cos
        const swell = Math.exp(-(((far - this.#wave) * 1.3) ** 2)) * 1.6
        const boil = 0.82 + 0.18 * Math.sin(time * (0.8 + seed) + seed * 40)
        const base =
          age *
          boil *
          (0.5 + 0.75 * (gas[i + LANE] ?? 0)) *
          (3.6 / far) ** 1.35 *
          (1.5 + this.#flare * 1.2 + swell)
        for (let image = 0; image < 2; image++) {
          // The second picture of the ring is thin and small, so it needs fewer dots.
          if (image === 1 && seed > 0.62) continue
          const x = this.#arrive(across, high, along, image === 1, sin, cos)
          // Gas that comes towards you is brighter and hotter, and gas that leaves is dim (Doppler).
          const shift = slow / (1 + orbit * x)
          const light = base * shift ** 2.5 * (image === 1 ? 0.7 : 1)
          if (light < 0.03) continue
          const px = middleX + seen.x * unit
          const py = middleY + seen.y * unit
          let close = 0
          if (on > 0) {
            const away = Math.hypot(px - atX, py - atY)
            if (away < 70) close = smooth(1 - away / 70) * on
          }
          // Every thread is a little hotter or cooler than its neighbours.
          const heat =
            (light * 0.36 + shift * (2.3 / far)) * (0.62 + 0.56 * seed) + swell * 0.15 + close * 0.2
          pen.dot(
            px,
            py,
            (gas[i + SIZE] ?? 1) *
              grain *
              (image === 0 ? seen.wide : 1) *
              (0.55 + 0.75 * Math.min(1.25, Math.sqrt(light))) +
              close * 0.6,
            Math.min(1, 0.16 + light * 0.95 + close * 0.3),
            Math.min(HEATS - 1, Math.floor(heat * HEATS * 0.82)),
          )
        }
      }
    }
    this.#halo(pen, unit, grain, cos)
    if (this.#jet > 0.02) this.#jets(pen, unit, grain, sin, cos)
    const place = { x: middleX, y: middleY, radius: unit * SHADOW }
    for (const star of this.#thrown) drawStar(pen, star, place, [STAR, HEATS - 1])
  }

  /** Light that nearly circles the hole piles up in a thin ring around the shadow. */
  #halo(pen: Pen, unit: number, grain: number, cos: number): void {
    const count = Math.round((Math.PI * 2 * SHADOW * unit) / 1.7)
    for (let i = 0; i < count; i++) {
      const seed = noise(i * 3.9)
      const angle = (i / count) * Math.PI * 2 + this.#time * (0.04 + 0.05 * seed)
      const far = SHADOW * (1.004 + 0.045 * noise(i * 6.7) ** 3)
      const x = Math.cos(angle) * far
      const y = Math.sin(angle) * far
      const side = (x * COS_ROLL + y * SIN_ROLL) / far
      const light =
        0.42 - 0.36 * side * cos + 0.16 * Math.sin(this.#time * (0.7 + seed) + seed * 40)
      pen.dot(
        this.#width / 2 + x * unit,
        this.#height / 2 + y * unit,
        grain * (0.45 + 0.55 * light) * (0.6 + 0.6 * seed),
        Math.min(1, 0.14 + light + this.#flare * 0.4),
        light > 0.66 ? 4 : light > 0.42 ? 3 : 2,
      )
    }
  }

  /** What it cannot swallow leaves along its axis. */
  #jets(pen: Pen, unit: number, grain: number, sin: number, cos: number): void {
    for (let i = 0; i < JET * 2; i++) {
      const seed = noise(i * 5.1)
      const way = (seed + this.#time * (0.34 + 0.12 * noise(i * 2.2))) % 1
      const up = 1.5 + way * 11
      const wide = 0.12 + up * 0.055
      const round = noise(i * 8.3) * Math.PI * 2 + this.#time * 3
      const out = Math.sqrt(noise(i * 3.3)) * wide
      const side = i % 2 ? 1 : -1
      this.#arrive(Math.sin(round) * out, up * side, Math.cos(round) * out, false, sin, cos)
      pen.dot(
        this.#width / 2 + this.#seen.x * unit,
        this.#height / 2 + this.#seen.y * unit,
        grain * (1.15 - 0.5 * way),
        this.#jet * (1 - way) ** 1.2 * 1.3,
        way < 0.22 ? HEATS - 1 : JETS,
      )
    }
  }

  /** The stars behind it, each where the hole makes it appear. */
  #sky(pen: Pen, shadow: number, pitch: number): void {
    const yaw = this.turn.yaw + this.#time * 0.012
    const [st, ct, su, cu] = [Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw)]
    const lens = LENS * shadow
    const [width, height] = [this.#width, this.#height]
    for (let i = 0; i < SKY; i++) {
      const [x, y, z] = [sky[i * 5] ?? 0, sky[i * 5 + 1] ?? 0, sky[i * 5 + 2] ?? 0]
      const deep = -(x * ct * su + y * st + z * ct * cu)
      if (deep < 0.25) continue
      const across = ((x * cu - z * su) / deep) * AWAY * shadow
      const down = ((x * su * st - y * ct + z * cu * st) / deep) * AWAY * shadow
      const flat = Math.sqrt(across * across + down * down) || 1
      const root = Math.sqrt(flat * flat + 4 * lens * lens)
      const beat = 0.8 + 0.2 * Math.sin(this.#time * (0.6 + (i % 7) * 0.13) + i)
      const [bright, size] = [sky[i * 5 + 3] ?? 0, sky[i * 5 + 4] ?? 0]
      // Light also comes around the other side, as a second and fainter star inside the ring.
      for (let image = 0; image < 2; image++) {
        const out = image === 0 ? (flat + root) / 2 : (flat - root) / 2
        if (Math.abs(out) < shadow * 1.05) continue
        const [px, py] = [(across / flat) * out, (down / flat) * out]
        const atX = width / 2 + px * COS_ROLL - py * SIN_ROLL
        const atY = height / 2 + px * SIN_ROLL + py * COS_ROLL
        if (atX < 0 || atY < 0 || atX > width || atY > height) continue
        const dim = image === 0 ? 1 : 0.7 * (out / lens) ** 2
        pen.dot(atX, atY, size, bright * beat * dim, INK)
      }
    }
  }
}
