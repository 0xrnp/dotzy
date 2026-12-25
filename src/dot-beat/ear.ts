import { BeatFinder } from './beat'

/** Bars of the spectrum, evenly spaced for an ear and not in hertz. */
export const BANDS = 48
const LOWEST = 45
const HIGHEST = 14_000
/** High sounds have less power and are heard as well as low ones. In decibels for each octave. */
const TILT = 3.6
/** Decibels from nothing to the top. */
const RANGE = 36
/** Decibels that the measure falls in a second, so that a quiet song fills the picture too. */
const FORGETS = 2.5
/** The quietest song that still fills it. The hum of a room does not. */
const LEAST = -58
/** Below this it is silence. As a share of the loudest that there is. */
const HUSH = 0.0006
/** Flashes a second at the most. More can hurt people. */
const FLASHES = 3

/** What is heard now. Everything is from 0 to 1. */
export interface Sound {
  /** From the lowest to the highest. */
  readonly bands: Float32Array
  low: number
  high: number
  /** How loud it is, for the ear and not for the eye: slow and even. */
  level: number
  /** Begins at the strength of a beat and falls. For what moves. */
  beat: number
  /** The same for what lights up, and so never more than three times a second. */
  flash: number
  /** Is another number after every beat. */
  beats: number
  /** The same for the flashes, for a light that runs through the picture. */
  flashes: number
  /** Seconds since the last of them. */
  dark: number
}

export const quiet = (): Sound => ({
  bands: new Float32Array(BANDS),
  low: 0,
  high: 0,
  level: 0,
  beat: 0,
  flash: 0,
  beats: 0,
  flashes: 0,
  dark: Number.POSITIVE_INFINITY,
})

/** A beat begins, and a flash with it if the last one is long enough ago. */
export function strike(sound: Sound, strength: number): void {
  sound.beat = Math.max(sound.beat, strength)
  sound.beats++
  if (sound.dark * FLASHES <= 1) return
  sound.flash = strength
  sound.flashes++
  sound.dark = 0
}

/** What stays of a sound when its source is gone, so that nothing stops in the air. */
export function fade(sound: Sound, dt: number): void {
  const left = Math.exp(-dt * 7)
  const less = (value: number) => (value < 0.004 ? 0 : value * left)
  for (let band = 0; band < sound.bands.length; band++)
    sound.bands[band] = less(sound.bands[band] ?? 0)
  sound.low = less(sound.low)
  sound.high = less(sound.high)
  sound.level = less(sound.level)
  sound.beat = less(sound.beat)
  sound.flash = less(sound.flash)
  sound.dark += dt
}

export interface Beat {
  /** From 0 to 1. */
  strength: number
  /** Beats in a minute, or `null` while that is not clear. */
  tempo: number | null
}

/** Listens to one node. It keeps nothing, and plays nothing. */
export class Ear {
  readonly sound = quiet()
  readonly #node: AudioNode
  readonly #meter: AnalyserNode
  readonly #wave: Float32Array<ArrayBuffer>
  readonly #spectrum: Float32Array<ArrayBuffer>
  readonly #finder = new BeatFinder()
  #loudest = LEAST

  constructor(node: AudioNode) {
    this.#node = node
    this.#meter = node.context.createAnalyser()
    this.#meter.fftSize = 2048
    this.#meter.smoothingTimeConstant = 0
    this.#wave = new Float32Array(this.#meter.fftSize)
    this.#spectrum = new Float32Array(this.#meter.frequencyBinCount)
    node.connect(this.#meter)
  }

  /** False while the browser waits for a press before it lets anything sound. */
  get isAwake(): boolean {
    return this.#node.context.state === 'running'
  }

  get tempo(): number | null {
    return this.#finder.tempo
  }

  /** How strong the wave is now, or 0 in silence. Costs next to nothing. */
  volume(): number {
    if (!this.isAwake) return 0
    this.#meter.getFloatTimeDomainData(this.#wave)
    let sum = 0
    for (const at of this.#wave) sum += at * at
    const volume = Math.sqrt(sum / this.#wave.length)
    return volume > HUSH ? volume : 0
  }

  /** Takes the sound of this moment in. Returns the beat that begins now, if one does. */
  hear(dt: number): Beat | null {
    const volume = this.volume()
    this.#meter.getFloatFrequencyData(this.#spectrum)
    const width = this.#node.context.sampleRate / this.#meter.fftSize
    const time = this.#node.context.currentTime
    const { sound } = this
    if (volume === 0) this.#spectrum.fill(Number.NEGATIVE_INFINITY)
    this.#measure(width, volume > 0, dt)

    const strength = this.#finder.hear(this.#spectrum, width, time)
    sound.beat *= Math.exp(-dt * 6.5)
    sound.flash *= Math.exp(-dt * 5)
    sound.dark += dt
    const decibels = 20 * Math.log10(volume)
    const level = volume > 0 ? Math.min(1, Math.max(0, (decibels + 60) / 48)) : 0
    sound.level += (level - sound.level) * (1 - Math.exp(-dt * 3))
    if (sound.level < 0.002) sound.level = 0
    if (sound.beat < 0.004) sound.beat = 0
    if (sound.flash < 0.004) sound.flash = 0
    if (strength === 0) return null
    strike(sound, strength)
    return { strength, tempo: this.#finder.tempo }
  }

  close(): void {
    try {
      this.#node.disconnect(this.#meter)
    } catch {
      // The page has taken it apart itself.
    }
  }

  #measure(width: number, sounds: boolean, dt: number): void {
    const { sound } = this
    const spectrum = this.#spectrum
    const octaves = Math.log2(HIGHEST / LOWEST)
    const step = 2 ** (octaves / BANDS / 2)
    let loudest = Number.NEGATIVE_INFINITY
    const up = 1 - Math.exp(-dt * 38)
    const down = 1 - Math.exp(-dt * 7)
    let low = 0
    let high = 0
    for (let band = 0; band < BANDS; band++) {
      const middle = LOWEST * 2 ** ((octaves * (band + 0.5)) / BANDS)
      const from = middle / step / width
      const to = (middle * step) / width
      let decibels = Number.NEGATIVE_INFINITY
      if (sounds) {
        if (to - from < 1.5) {
          // Narrower than what is measured, so it is somewhere between two of them.
          const at = middle / width
          const before = spectrum[Math.floor(at)] ?? decibels
          const after = spectrum[Math.floor(at) + 1] ?? decibels
          decibels = Math.max(-200, before) * (1 - (at % 1)) + Math.max(-200, after) * (at % 1)
        } else
          for (let bin = Math.ceil(from); bin <= to; bin++)
            decibels = Math.max(decibels, spectrum[bin] ?? decibels)
        decibels += TILT * Math.log2(middle / 1000)
      }
      if (decibels > loudest) loudest = decibels
      const share = Math.min(1, Math.max(0, 1 + (decibels - this.#loudest) / RANGE))
      const wanted = share * share * (3 - 2 * share)
      const old = sound.bands[band] ?? 0
      const next = old + (wanted - old) * (wanted > old ? up : down)
      sound.bands[band] = next < 0.003 ? 0 : next
      if (band < 9) low += next / 9
      if (band >= 34) high += next / (BANDS - 34)
    }
    sound.low = low
    sound.high = high
    this.#loudest = Math.max(LEAST, this.#loudest - FORGETS * dt, Math.min(0, loudest))
  }
}
