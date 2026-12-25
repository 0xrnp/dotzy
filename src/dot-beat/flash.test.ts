import { describe, expect, it } from 'vitest'
import { Bars } from './bars'
import type { Brush } from './brush'
import { type Beat, Ear } from './ear'
import { Rings } from './rings'
import { Sky } from './sky'
import { drum, every, mix, noise, RATE, spectrumAt } from './sound.test.helper'
import type { View } from './view'

const [WIDTH, HEIGHT, CELL] = [360, 180, 30]
const FRAMES = 60
/** Fewer dots than these in one part, such as a spark or a star, give little light. */
const FEW = 8
/** A change from which on it can be seen as a flash, as a share of all light. */
const SEEN = 0.1

/** Hears a made sound as the browser would give it. */
function earOf(sound: Float32Array) {
  let at = 0
  const meter = {
    fftSize: 2048,
    frequencyBinCount: 1024,
    smoothingTimeConstant: 0,
    getFloatTimeDomainData: (into: Float32Array) =>
      into.set(sound.subarray(Math.max(0, at - into.length), Math.max(into.length, at))),
    getFloatFrequencyData: (into: Float32Array) => into.set(spectrumAt(sound, at)),
  }
  const context = {
    state: 'running',
    sampleRate: RATE,
    createAnalyser: () => meter,
    get currentTime() {
      return at / RATE
    },
  }
  const node = { context, connect: () => {}, disconnect: () => {} }
  const ear = new Ear(node as unknown as AudioNode)
  return (dt: number): { ear: Ear; beat: Beat | null } => {
    at += Math.round(dt * RATE)
    return { ear, beat: ear.hear(dt) }
  }
}

/** How often each part of a list got brighter and darker again, at the most in any second. */
class Flashes {
  readonly #low: number[] = []
  readonly #high: number[] = []
  readonly #up: boolean[] = []
  readonly #at: number[][] = []

  look(part: number, light: number, time: number) {
    const low = Math.min(this.#low[part] ?? light, light)
    const high = Math.max(this.#high[part] ?? light, light)
    this.#low[part] = low
    this.#high[part] = high
    if (!this.#up[part] && light - low >= SEEN) {
      this.#up[part] = true
      this.#high[part] = light
      const known = this.#at[part] ?? []
      this.#at[part] = known
      known.push(time)
    } else if (this.#up[part] && high - light >= SEEN) {
      this.#up[part] = false
      this.#low[part] = light
    }
  }

  /** The share of all parts that did it more than three times within one second. */
  tooOften(parts: number): number {
    const bad = this.#at.filter((times) =>
      times.some((time, i) => (times[i + 3] ?? Number.POSITIVE_INFINITY) - time < 0.99),
    )
    return bad.length / parts
  }
}

/**
 * How the dots look on average in each part of the picture: how strong, how much in colour, and
 * how much of the paper they cover. Dots that only pass through a part do not count as light.
 */
function watch(view: View, sound: Float32Array) {
  const [across, down] = [WIDTH / CELL, HEIGHT / CELL]
  const parts = across * down
  const looks = [0, 1, 2].map(() => ({ sum: new Float32Array(parts), seen: new Flashes() }))
  const dots = new Float32Array(parts)
  const brush = {
    dot(x: number, y: number, radius: number, strength: number, lit: number) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return
      const part = Math.floor(y / CELL) * across + Math.floor(x / CELL)
      const strong = Math.min(1, Math.max(0, strength))
      dots[part] = (dots[part] ?? 0) + 1
      const values = [strong, strong * Math.min(1, Math.max(0, lit)), (strong * radius ** 2) / 12]
      looks.forEach(({ sum }, i) => {
        sum[part] = (sum[part] ?? 0) + (values[i] ?? 0)
      })
    },
  }
  view.resize(WIDTH, HEIGHT)
  const hear = earOf(sound)
  for (let time = 0; time < sound.length / RATE; time += 1 / FRAMES) {
    const { ear } = hear(1 / FRAMES)
    view.step(ear.sound, 1 / FRAMES)
    dots.fill(0)
    for (const { sum } of looks) sum.fill(0)
    view.draw(ear.sound, brush as unknown as Brush)
    for (const { sum, seen } of looks)
      sum.forEach((one, part) => {
        seen.look(part, one / Math.max(FEW, dots[part] ?? 0), time)
      })
  }
  return Math.max(...looks.map(({ seen }) => seen.tooOften(parts)))
}

const kinds = { rings: Rings, bars: Bars, sky: Sky }
const crack = (loud: number) => (since: number) =>
  since < 0.05 ? loud * Math.sin(since * since * 9e6) * (1 - since / 0.05) : 0

describe('fast music', () => {
  for (const [name, Kind] of Object.entries(kinds))
    it.each([4, 6])(`${name} does not flash with %i drums a second`, (times) => {
      const sound = mix(
        every(1 / times, 3, drum(0.6)),
        every(1 / times, 3, crack(0.3)),
        noise(3, 0.002),
      )
      // The rule for the web allows a quarter of what somebody looks at.
      expect(watch(new Kind(), sound)).toBeLessThan(0.15)
    })
})
