/** Sounds made with numbers, and the spectrum that an `AnalyserNode` would give of them. */
export const RATE = 48_000
const SIZE = 2048

const WINDOW = Float64Array.from({ length: SIZE }, (_, i) => {
  const at = (2 * Math.PI * i) / SIZE
  return 0.42 - 0.5 * Math.cos(at) + 0.08 * Math.cos(2 * at)
})

/** The same numbers in every run. */
export function dice(seed = 7): () => number {
  let at = seed
  return () => {
    at = (at * 1_103_515_245 + 12_345) % 2_147_483_648
    return at / 2_147_483_648
  }
}

export const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE))

export function noise(seconds: number, loud: number, seed = 7): Float32Array {
  const roll = dice(seed)
  return silence(seconds).map(() => (roll() * 2 - 1) * loud)
}

export function mix(...sounds: Float32Array[]): Float32Array {
  const [first = silence(0), ...rest] = sounds
  return first.map((one, i) => rest.reduce((sum, sound) => sum + (sound[i] ?? 0), one))
}

/** Something short, again and again. `sound` gets the seconds since it began. */
export function every(
  period: number,
  seconds: number,
  sound: (since: number) => number,
  after = 0,
): Float32Array {
  return silence(seconds).map((_, i) => {
    const at = i / RATE - after
    return at < 0 ? 0 : sound(at % period)
  })
}

export const click = (loud: number) => (since: number) =>
  since < 0.012 ? loud * Math.sin(2 * Math.PI * 1000 * since) * (1 - since / 0.012) : 0

/** A drum: a tone that falls from 130 to 48 hertz. */
export const drum = (loud: number) => (since: number) =>
  loud *
  Math.exp(-since * 14) *
  Math.sin(2 * Math.PI * (48 * since + 3 * (1 - Math.exp(-since * 28))))

/** In decibels, for the last samples before `end`. */
export function spectrumAt(sound: Float32Array, end: number): Float32Array {
  const re = new Float64Array(SIZE)
  const im = new Float64Array(SIZE)
  for (let i = 0, j = 0; i < SIZE; i++) {
    re[j] = (sound[end - SIZE + i] ?? 0) * (WINDOW[i] ?? 0)
    let bit = SIZE >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j |= bit
  }
  for (let size = 2; size <= SIZE; size *= 2) {
    const angle = (-2 * Math.PI) / size
    for (let k = 0; k < size / 2; k++) {
      const cos = Math.cos(angle * k)
      const sin = Math.sin(angle * k)
      for (let a = k; a < SIZE; a += size) {
        const b = a + size / 2
        const x = re[b] ?? 0
        const y = im[b] ?? 0
        const realTurned = x * cos - y * sin
        const otherTurned = x * sin + y * cos
        re[b] = (re[a] ?? 0) - realTurned
        im[b] = (im[a] ?? 0) - otherTurned
        re[a] = (re[a] ?? 0) + realTurned
        im[a] = (im[a] ?? 0) + otherTurned
      }
    }
  }
  return Float32Array.from(
    { length: SIZE / 2 },
    (_, i) => 20 * Math.log10(Math.hypot(re[i] ?? 0, im[i] ?? 0) / SIZE),
  )
}
