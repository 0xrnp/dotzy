import type { Pen } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Tone } from '../engine/wire'
import { BLUE, evenBall, heatOf, Space, VIOLET } from '../space/space'

const DOTS = 5200
const STAR = 0.46
const THREADS = 74
/** Seconds that it falls in on itself before it blows up. */
const FALL = 0.9
/** Seconds until all of it has flown apart. After that it only breathes. */
const APART = 7
/** It gathers again by running backwards, this many times as fast. */
const BACK = 3.2

const INK = 0
/** The first of five heats. */
const HEAT = 1
const COOL = 6
const FAR = 7

export interface StarLook {
  speed: number
  exploded: boolean
  color: Tone | undefined
  onPress: () => void
}

/** Pulls the dots of a ball together into short, crooked threads that lie all over it. */
function threadsOf(ball: Float32Array): Float32Array {
  const middles = evenBall(THREADS)
  const places = new Float32Array(ball.length)
  for (let i = 0; i < ball.length; i += 3) {
    const [x, y, z] = [ball[i] ?? 0, ball[i + 1] ?? 0, ball[i + 2] ?? 0]
    let nearest = 0
    let most = -1
    for (let k = 0; k < middles.length; k += 3) {
      // Some reach further than others, so that they are not all as long.
      const reach = 0.04 * noise(k * 2.3)
      const close = x * (middles[k] ?? 0) + y * (middles[k + 1] ?? 0) + z * (middles[k + 2] ?? 0)
      if (close + reach <= most) continue
      most = close + reach
      nearest = k
    }
    const [mX, mY, mZ] = [
      middles[nearest] ?? 0,
      middles[nearest + 1] ?? 0,
      middles[nearest + 2] ?? 0,
    ]
    // Two directions on the ball: along the thread, and across it.
    const flat = Math.hypot(mX, mZ) || 1
    const [eX, eZ] = [-mZ / flat, mX / flat]
    const [nX, nY, nZ] = [mY * eZ, mZ * eX - mX * eZ, -mY * eX]
    const turned = noise(nearest * 5.9) * Math.PI
    const [sin, cos] = [Math.sin(turned), Math.cos(turned)]
    const [tX, tY, tZ] = [eX * cos + nX * sin, nY * sin, eZ * cos + nZ * sin]
    const [cX, cY, cZ] = [nX * cos - eX * sin, nY * cos, nZ * cos - eZ * sin]
    const along = (x * tX + y * tY + z * tZ) * 1.35
    const across = x * cX + y * cY + z * cZ
    const bent = 0.05 * Math.sin(along * 14 + nearest) + 0.03 * Math.sin(along * 31 + nearest * 2)
    const beside = across * (0.06 + 0.3 * noise(i * 4.7) ** 4) + bent
    places.set(
      [mX + tX * along + cX * beside, mY + tY * along + cY * beside, mZ + tZ * along + cZ * beside],
      i,
    )
  }
  return places
}

/** A star that burns, blows up and leaves a pulsar behind. */
export class Star extends Space {
  readonly #ball: Float32Array
  /** Where each dot of the ball ends up once the cloud has torn. */
  readonly #threads: Float32Array
  #look: StarLook | null = null
  /** Seconds since it began to fall in. 0 while it burns. */
  #since = 0

  constructor(still = false) {
    super(still, 0.3, 0.35, 4.5)
    this.#ball = evenBall(still ? DOTS / 2 : DOTS)
    this.#threads = threadsOf(this.#ball)
  }

  show(look: StarLook): void {
    this.#look = look
    this.speed = look.speed
    this.paint(['ink', ...heatOf(look.color), BLUE, VIOLET])
  }

  press(): void {
    this.#look?.onPress()
  }

  protected move(dt: number): void {
    if (this.#look?.exploded) this.#since = Math.min(APART, this.#since + dt)
    else this.#since = Math.max(0, this.#since - dt * BACK)
  }

  protected settle(): void {
    this.#since = this.#look?.exploded ? APART : 0
  }

  draw(pen: Pen): void {
    this.aim()
    this.sky(pen, INK)
    if (this.#since < FALL) this.#burning(pen, smooth(this.#since / FALL))
    else {
      const since = this.#since - FALL
      this.#remains(pen, since)
      if (since < 1.8) this.#shock(pen, since)
      if (since > 1) this.#pulsar(pen, smooth((since - 1) / 2))
    }
  }

  #burning(pen: Pen, fall: number): void {
    const ball = this.#ball
    const { time, grain } = this
    const [sin, cos] = [Math.sin(time * 0.12), Math.cos(time * 0.12)]
    for (let i = 0; i < ball.length; i += 3) {
      const [a, y, b] = [ball[i] ?? 0, ball[i + 1] ?? 0, ball[i + 2] ?? 0]
      const seed = noise(i * 1.3)
      const boil =
        Math.sin(a * 6 + time * 0.7 + Math.sin(y * 7 - time * 0.5) * 1.5) *
        Math.cos(b * 6 - time * 0.6 + y * 3)
      const flame = Math.max(0, boil - 0.5) * (0.15 + 0.6 * seed ** 2) * (1 - fall)
      // It trembles just before it goes.
      const shake = fall > 0 ? 0.02 * fall * Math.sin(this.#since * 90 + i) : 0
      const far = (STAR + 0.012 * boil + flame * 0.6 + shake) * (1 - 0.93 * fall)
      const seen = this.see((a * cos - b * sin) * far, y * far, (a * sin + b * cos) * far)
      // Its other half is behind it, but for the flames at the edge.
      if (seen.front < -0.04 && flame < 0.05) continue
      const heat = Math.min(1, 0.45 + 0.42 * boil + (seed - 0.5) * 0.3 + fall * 0.8)
      pen.dot(
        seen.x,
        seen.y,
        grain * (0.7 + 0.85 * heat) * (1 - Math.min(0.5, flame * 1.5)),
        0.4 + 0.6 * heat,
        HEAT + Math.min(4, Math.max(0, Math.floor(heat * 4.9))),
      )
    }
  }

  #remains(pen: Pen, since: number): void {
    const ball = this.#ball
    const grain = this.grain
    const grown = 1 - Math.exp(-since * 0.95)
    const spread = (1.06 + 0.02 * Math.sin(this.time * 0.4)) * grown
    const hot = Math.exp(-since * 0.6)
    const [sin, cos] = [Math.sin(this.time * 0.05), Math.cos(this.time * 0.05)]
    // Every part of it drifts to the thread that is nearest.
    const fold = 0.94 * smooth(since / 4.5)
    for (let i = 0; i < ball.length; i += 3) {
      const [x, y, z] = [ball[i] ?? 0, ball[i + 1] ?? 0, ball[i + 2] ?? 0]
      const seed = noise(i * 1.3)
      const a = x + ((this.#threads[i] ?? 0) - x) * fold
      const up = y + ((this.#threads[i + 1] ?? 0) - y) * fold
      const b = z + ((this.#threads[i + 2] ?? 0) - z) * fold
      // By the place in the thread, so that one thread is bright and the next one dim.
      const finger = Math.abs(
        Math.sin(a * 5 + Math.sin(up * 6) * 2) * Math.cos(b * 5 + a * 3 + up * 2),
      )
      const shell = seed < 0.82
      const layer = shell
        ? 0.84 + 0.22 * finger + 0.03 * noise(i * 3.7)
        : 0.25 + 0.6 * noise(i * 3.1)
      const far = (0.03 + spread * layer) / Math.sqrt(a * a + up * up + b * b)
      const seen = this.see((a * cos - b * sin) * far, up * far, (a * sin + b * cos) * far)
      const heat = hot * (0.8 + 0.4 * seed) + 0.16 + 0.4 * finger
      const cooled = !shell && since > 1.6 + seed * 3
      const tone = cooled
        ? seed > 0.95
          ? FAR
          : COOL
        : HEAT + Math.min(4, Math.max(0, Math.floor(heat * 5.4)))
      const near = 0.72 + 0.28 * smooth(seen.front + 0.6)
      pen.dot(
        seen.x,
        seen.y,
        grain * seen.near * (0.68 + 0.6 * finger + hot * hot * 1.5),
        Math.min(1, (0.42 + 0.55 * finger) * near + hot * 0.7),
        tone,
      )
    }
  }

  /** Runs ahead of everything else. */
  #shock(pen: Pen, since: number): void {
    const far = 0.1 + since * 1.7
    const left = (1 - since / 1.8) ** 1.4
    for (let ring = 0; ring < 3; ring++) {
      const count = 260
      for (let i = 0; i < count; i++) {
        const angle = (i / count + ring * 0.0013) * Math.PI * 2
        const out = far - ring * 0.035 * (1 + since)
        const seen = this.see(Math.cos(angle) * out, 0, Math.sin(angle) * out)
        pen.dot(seen.x, seen.y, this.grain * seen.near * (1.4 - ring * 0.35), left, HEAT + 4 - ring)
      }
    }
  }

  /** What is left of its heart: small, quick, and with two beams. */
  #pulsar(pen: Pen, on: number): void {
    const { grain, time } = this
    const step = Math.floor(this.#ball.length / 3 / 110) * 3
    for (let i = 0; i < this.#ball.length; i += step) {
      const [x, y, z] = [this.#ball[i] ?? 0, this.#ball[i + 1] ?? 0, this.#ball[i + 2] ?? 0]
      const seen = this.see(x * 0.036, y * 0.036, z * 0.036)
      pen.dot(seen.x, seen.y, grain * 1.1, on, HEAT + 4)
    }
    const [turn, tip] = [time * 2.4, 0.72]
    const [aX, aY, aZ] = [
      Math.cos(turn) * Math.cos(tip),
      Math.sin(tip),
      Math.sin(turn) * Math.cos(tip),
    ]
    for (let i = 0; i < 640; i++) {
      // Each of them flies outwards, so the beam streams.
      const way = (noise(i * 2.9) + time * 0.55) % 1
      const out = (0.05 + way * 0.95) * (i % 2 ? 1 : -1)
      const wide = Math.abs(out) * 0.07
      const seen = this.see(
        aX * out + (noise(i * 5.1) - 0.5) * wide * 2,
        aY * out + (noise(i * 8.3) - 0.5) * wide * 2,
        aZ * out + (noise(i * 3.3) - 0.5) * wide * 2,
      )
      const facing = 0.4 + 0.6 * smooth(seen.front * 1.4 + 0.45)
      const light = on * (1 - way) ** 1.2 * facing * 1.25
      pen.dot(seen.x, seen.y, grain * (1.2 - 0.5 * way), light, way < 0.18 ? HEAT + 4 : COOL)
    }
  }
}
