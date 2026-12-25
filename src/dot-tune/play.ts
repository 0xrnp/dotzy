import { holdAudio, pageAudio } from '../dot-beat/audio'
import { hertzOf } from './pitch'
import { stepsOf, type TuneNote, type TuneScale } from './tune'

const SOUNDS = ['soft', 'bell', 'string'] as const
export type TuneSound = (typeof SOUNDS)[number]

export const isSound = (name: unknown): name is TuneSound => SOUNDS.some((one) => one === name)

/** Tones over the first one: how many times as high, how loud, and how fast they go. */
const VOICES: Record<
  TuneSound,
  {
    type: OscillatorType
    parts: readonly (readonly [times: number, loud: number, fade: number])[]
    /** Seconds until it is there. */
    rise: number
    /** Seconds that it rings after its end. */
    rings: number
    /** How many times as high as the tone the filter opens and closes. */
    open: number
  }
> = {
  soft: {
    type: 'triangle',
    parts: [
      [1, 1, 1.6],
      [2, 0.16, 0.7],
    ],
    rise: 0.018,
    rings: 0.28,
    open: 5,
  },
  bell: {
    type: 'sine',
    parts: [
      [1, 0.8, 1.9],
      [2.76, 0.28, 0.6],
      [5.4, 0.1, 0.25],
    ],
    rise: 0.004,
    rings: 0.9,
    open: 12,
  },
  string: {
    type: 'sawtooth',
    parts: [
      [1, 0.5, 0.8],
      [1.004, 0.3, 0.7],
    ],
    rise: 0.004,
    rings: 0.2,
    open: 7,
  },
}

/** Plays one tone into `out`. */
export function strike(
  out: AudioNode,
  sound: TuneSound,
  tone: { note: number; at: number; long: number; loud: number },
): void {
  const { context } = out
  const { type, parts, rise, rings, open } = VOICES[sound]
  const { at, long, loud } = tone
  const hertz = hertzOf(tone.note)
  const end = at + long + rings
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(12_000, hertz * open), at)
  filter.frequency.exponentialRampToValueAtTime(Math.min(9000, hertz * 1.8), at + 0.5)
  filter.connect(out)
  parts.forEach(([times, share, fade], i) => {
    const wave = context.createOscillator()
    const volume = context.createGain()
    wave.type = type
    wave.frequency.setValueAtTime(hertz * times, at)
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(loud * share, at + rise)
    volume.gain.setTargetAtTime(0, at + rise, fade)
    volume.gain.setTargetAtTime(0, at + long, rings / 4)
    wave.connect(volume)
    volume.connect(filter)
    wave.start(at)
    wave.stop(end)
    if (i === 0) wave.onended = () => filter.disconnect()
  })
}

/** Chords on these steps of the scale go with nearly every tune. */
const DEGREES = [0, 3, 4, 5]
/** Steps of the tune that share a chord. */
export const BAR = 4

/** One chord for each four steps, that has as much of the tune in it as can be. */
export function chordsFor(
  tune: readonly TuneNote[],
  steps: number,
  scale: TuneScale,
  home: number,
): number[][] {
  // Five notes are too few for chords, and twelve too many. Both go with those of seven.
  const seven = stepsOf(scale === 'minor' ? 'minor' : 'major')
  const last = tune.reduce((most, { step }) => Math.max(most, Math.floor(step / BAR)), 0)
  let before = -1
  return Array.from({ length: Math.ceil(steps / BAR) }, (_, bar) => {
    let best = 0
    let most = Number.NEGATIVE_INFINITY
    for (const degree of DEGREES) {
      const chord = [0, 2, 4].map((up) => seven[(degree + up) % 7])
      // It begins and ends at home, and does not stand still in between.
      let score = degree === 0 && (bar === 0 || bar === last) ? 0.6 : 0
      if (degree === before) score -= 0.35
      for (const { step, note, length } of tune) {
        const shared = Math.min(step + length, (bar + 1) * BAR) - Math.max(step, bar * BAR)
        const at = chord.indexOf((((note - home) % 12) + 12) % 12)
        if (shared > 0 && at >= 0) score += shared * (at === 0 ? 1.2 : 1)
      }
      if (score > most) {
        most = score
        best = degree
      }
    }
    before = best
    const [root = 0, third = 0, fifth = 0] = [0, 2, 4].map((up) => seven[(best + up) % 7] ?? 0)
    // Under the tune, and close together.
    return [home - 24 + root, home - 12 + root, home - 12 + third, home - 12 + fifth]
  })
}

export interface Playing {
  tune: readonly TuneNote[]
  steps: number
  /** Seconds of one step. */
  pace: number
  sound: TuneSound
  chords: boolean
  scale: TuneScale
  home: number
  loop: boolean
  /** From 0 to 1. */
  volume: number
}

/** Seconds that are planned ahead, and the same while nobody looks and timers are late. */
const AHEAD = 0.14
const AHEAD_HIDDEN = 1.6
const TICK = 40
/** The loudest that it gets, as a share of what is possible. */
const MODEST = 0.34

/** Only one plays at a time on a page. */
let current: TunePlayer | null = null

/** For somebody who begins to hum, and would hear it as well. */
export const stopTunes = (): void => current?.stop()

export class TunePlayer {
  readonly #now: () => Playing
  readonly #onEnd: () => void
  readonly #onStep: (step: number, notes: readonly TuneNote[]) => void
  #timer: ReturnType<typeof setInterval> | undefined
  #release = () => {}
  #out: GainNode | null = null
  #volume = 0
  /** The steps that are planned and not over. */
  #planned: { step: number; at: number; pace: number; told: boolean }[] = []
  #next = 0
  #at = 0
  #ends = Number.POSITIVE_INFINITY

  constructor(
    now: () => Playing,
    on: { end: () => void; step: (step: number, notes: readonly TuneNote[]) => void },
  ) {
    this.#now = now
    this.#onEnd = on.end
    this.#onStep = on.step
  }

  get plays(): boolean {
    return current === this
  }

  /** False where the browser has no sound. */
  start(): boolean {
    current?.stop()
    const out = this.#open()
    if (!out) return false
    current = this
    this.#next = 0
    this.#at = 0
    this.#planned = []
    this.#ends = Number.POSITIVE_INFINITY
    this.#timer = setInterval(() => this.#plan(), TICK)
    this.#plan()
    return true
  }

  stop(): void {
    if (!this.plays) return
    current = null
    clearInterval(this.#timer)
    this.#planned = []
    this.#close()
    this.#onEnd()
  }

  /** One note by itself, as an answer to a finger. */
  sample(note: number): void {
    if (this.plays) return
    const out = this.#open()
    if (!out) return
    const { sound } = this.#now()
    const tone = () =>
      strike(out, sound, { note, at: out.context.currentTime + 0.01, long: 0.16, loud: 1 })
    if (out.context.state === 'running') tone()
    else out.context.addEventListener('statechange', tone, { once: true })
    this.#close(1500)
  }

  /** Where it is, in steps with a fraction, or `null` before the first and while it does not play. */
  position(): number | null {
    const context = this.#out?.context
    if (!this.plays || !context) return null
    const now = context.currentTime - (pageAudio()?.outputLatency || 0)
    while (this.#planned[1] && this.#planned[1].at <= now) this.#planned.shift()
    const [here] = this.#planned
    if (!here || here.at > now) return null
    if (!here.told) {
      here.told = true
      this.#onStep(
        here.step,
        this.#now().tune.filter(({ step }) => step === here.step),
      )
    }
    return here.step + Math.min(1, (now - here.at) / here.pace)
  }

  #open(): GainNode | null {
    const context = pageAudio()
    if (!context) return null
    this.#release()
    this.#release = holdAudio()
    const out = context.createGain()
    this.#volume = this.#now().volume
    out.gain.setValueAtTime(MODEST * this.#volume, context.currentTime)
    // Several notes at once are not louder than the page wants.
    const limit = context.createDynamicsCompressor()
    out.connect(limit)
    limit.connect(context.destination)
    this.#out = out
    return out
  }

  /** Lets it die away, because a tone that is cut off clicks. */
  #close(after = 0): void {
    const out = this.#out
    const release = this.#release
    this.#release = () => {}
    if (!out) {
      release()
      return
    }
    const { currentTime } = out.context
    if (after === 0) out.gain.setTargetAtTime(0, currentTime, 0.03)
    this.#out = null
    setTimeout(() => {
      out.disconnect()
      release()
    }, after || 250)
  }

  #plan(): void {
    const out = this.#out
    if (out?.context.state !== 'running') return
    const { currentTime } = out.context
    const { volume } = this.#now()
    if (volume !== this.#volume) {
      this.#volume = volume
      out.gain.setTargetAtTime(MODEST * volume, currentTime, 0.03)
    }
    if (currentTime >= this.#ends) {
      this.stop()
      return
    }
    // It begins now, or it was away for so long that catching up would be a mess.
    if (this.#at < currentTime - 0.3) this.#at = currentTime + 0.07
    const until = currentTime + (document.hidden ? AHEAD_HIDDEN : AHEAD)
    while (this.#at < until && this.#ends === Number.POSITIVE_INFINITY) this.#step(out)
  }

  #step(out: GainNode): void {
    const { tune, steps, pace, sound, chords, scale, home, loop } = this.#now()
    let last = 0
    for (const { step, length } of tune) last = Math.max(last, step + length)
    // To the end of the bar, so that it goes round in time.
    const all = Math.min(steps, Math.ceil(last / BAR) * BAR)
    if (this.#next >= all) {
      this.#next = 0
      if (!loop || all === 0) {
        this.#ends = this.#at + 0.35
        return
      }
    }
    const step = this.#next
    const at = this.#at
    for (const one of tune)
      if (one.step === step)
        strike(out, sound, { note: one.note, at, long: one.length * pace * 0.92, loud: 1 })
    if (chords && step % BAR === 0) {
      const [root = 0, ...rest] = chordsFor(tune, steps, scale, home)[step / BAR] ?? []
      strike(out, 'soft', { note: root, at, long: pace * BAR * 0.9, loud: 0.5 })
      rest.forEach((note, i) => {
        strike(out, 'soft', { note, at: at + i * 0.03, long: pace * BAR * 0.8, loud: 0.17 })
      })
    }
    this.#planned.push({ step, at, pace, told: false })
    this.#next++
    this.#at += pace
  }
}
