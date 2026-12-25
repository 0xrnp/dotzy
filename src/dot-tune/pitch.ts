/** From the lowest that people hum to the highest that they whistle, in hertz. */
const LOWEST = 75
const HIGHEST = 2700
/** How different a wave may be from itself a moment later and still be a tone. */
const ALIKE = 0.13
const PERHAPS = 0.28
/** Quieter than this is a room and not a voice. As a share of the loudest that there is. */
const HUSH = 0.004

export interface Pitch {
  /** 0 when there is no tone. */
  hertz: number
  /** How strong the wave is, from 0 to 1. */
  loud: number
}

/** Samples that are needed at a rate. */
export const windowFor = (rate: number): number => 2 ** Math.ceil(Math.log2((2.6 * rate) / LOWEST))

/**
 * The tone of one voice, by the YIN method: the time after which the wave is most like itself. It
 * takes the first good one, because a wave is also like itself after twice that time.
 */
export function findPitch(wave: Float32Array, rate: number): Pitch {
  let mean = 0
  for (const at of wave) mean += at
  mean /= Math.max(1, wave.length)
  let power = 0
  for (const at of wave) power += (at - mean) * (at - mean)
  const loud = Math.sqrt(power / Math.max(1, wave.length))
  if (!(loud > HUSH)) return { hertz: 0, loud: 0 }

  const longest = Math.min(Math.floor(rate / LOWEST), wave.length >> 1)
  const shortest = Math.max(2, Math.floor(rate / HIGHEST))
  const span = wave.length - longest - 1
  /** How different it is after so many samples, compared with all shorter times. */
  const apart = new Float32Array(longest + 2)
  let sum = 0
  let best = 0
  let found = 0
  for (let lag = 1; lag <= longest; lag++) {
    let differs = 0
    for (let i = 0; i < span; i++) {
      const by = (wave[i] ?? 0) - (wave[i + lag] ?? 0)
      differs += by * by
    }
    sum += differs
    apart[lag] = sum > 0 ? (differs * lag) / sum : 1
    if (lag <= shortest) continue
    const before = lag - 1
    const value = apart[before] ?? 1
    if (best === 0 || value < (apart[best] ?? 1)) best = before
    // The bottom of the first dip that is deep enough.
    if (value < ALIKE && (apart[lag] ?? 1) >= value) {
      found = before
      break
    }
  }
  if (found === 0) found = (apart[best] ?? 1) < PERHAPS ? best : 0
  if (found === 0) return { hertz: 0, loud }
  const [a, b, c] = [apart[found - 1] ?? 1, apart[found] ?? 1, apart[found + 1] ?? 1]
  const curve = a - 2 * b + c
  const lag = found + (curve > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / curve)) : 0)
  return { hertz: rate / lag, loud }
}

/** As on a piano: 69 is the A of 440 hertz, and each key is one more. */
export const keyOf = (hertz: number): number => 69 + 12 * Math.log2(hertz / 440)
export const hertzOf = (key: number): number => 440 * 2 ** ((key - 69) / 12)
