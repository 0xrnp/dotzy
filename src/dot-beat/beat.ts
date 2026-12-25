/** Parts of the sound that a beat is looked for in, from and to in hertz, and how much each says. */
const PARTS = [
  { from: 30, to: 110, weight: 1 },
  { from: 110, to: 260, weight: 0.8 },
  { from: 260, to: 2000, weight: 0.45 },
  { from: 2000, to: 9000, weight: 0.4 },
] as const
/** Decibels below the loudest of late that still count. */
const RANGE = 30
/** Decibels that the memory of the loudest falls in a second, so that a quiet song is as clear. */
const FORGETS = 1.5
/** Below this nothing is heard, and nothing can be a beat. */
const HUSH = -66
/** Seconds that a part is compared with. Longer than a frame, so that a slow phone finds the same. */
const BEFORE = { from: 0.028, to: 0.11 }
/** Seconds of rises that the threshold is made from. */
const RECENT = 1.4
/** A rise that counts as one, whatever came before. */
const LEAST = 0.36
/** Seconds between two beats at the least. */
const REST = 0.27

/** Samples of the rises for the tempo: how many in a second, and for how many seconds. */
const RATE = 100
const MEMORY = 6
const SLOWEST = 54
/** Below this it is nearly always two beats that are taken for one, and has to be far better. */
const SLOW = 66
const FASTEST = 212

const power = (decibels: number) => 10 ** (decibels / 10)

/**
 * Finds the beat in one spectrum after another: a rise in the low parts that stands out from the
 * rises of the last second. Loudness is always compared with that of the song itself.
 */
export class BeatFinder {
  #loudest = HUSH
  /** The parts of the last frames, newest last. */
  #past: { time: number; parts: number[] }[] = []
  #rises: { time: number; rise: number }[] = []
  #last = Number.NEGATIVE_INFINITY
  #before = 0
  readonly #ring = new Float32Array(RATE * MEMORY)
  /** The slot of the ring that was written last, counted from the first sound. */
  #slot = -1
  #first = 0
  #tempo: number | null = null

  /** Beats in a minute, or `null` while nothing repeats. */
  get tempo(): number | null {
    return this.#tempo
  }

  /**
   * @param spectrum decibels, as an `AnalyserNode` without smoothing gives them
   * @param width hertz from one of them to the next
   * @param time in seconds
   * @returns how strong the beat is that begins now, from 0 for none to 1
   */
  hear(spectrum: Float32Array, width: number, time: number): number {
    const past = this.#past
    const since = time - (past.at(-1)?.time ?? time)
    // The clock went back or the tab was away: what was before has nothing to do with now.
    if (since < 0 || since > 1) this.reset()

    let total = 0
    const powers = PARTS.map(({ from, to }) => {
      let sum = 0
      const end = Math.min(spectrum.length - 1, Math.round(to / width))
      for (let bin = Math.max(1, Math.round(from / width)); bin <= end; bin++)
        sum += power(spectrum[bin] ?? Number.NEGATIVE_INFINITY)
      total += sum
      return sum
    })
    const loud = 10 * Math.log10(total)
    this.#loudest = Math.max(loud, this.#loudest - FORGETS * Math.max(0, since), HUSH + 8)
    const parts = powers.map((one) =>
      Math.max(0, 1 + (10 * Math.log10(one) - this.#loudest) / RANGE),
    )

    let rise = 0
    PARTS.forEach(({ weight }, part) => {
      let sum = 0
      let count = 0
      for (const { time: then, parts } of past) {
        const ago = time - then
        if (ago < BEFORE.from || ago > BEFORE.to) continue
        sum += parts[part] ?? 0
        count++
      }
      if (count > 0) rise += weight * Math.max(0, (parts[part] ?? 0) - sum / count)
    })
    if (!(loud > HUSH)) rise = 0
    past.push({ time, parts })
    while (past[0] && time - past[0].time > BEFORE.to) past.shift()
    this.#remember(rise, time)

    const rises = this.#rises
    while (rises[0] && time - rises[0].time > RECENT) rises.shift()
    let mean = 0
    for (const one of rises) mean += one.rise
    mean /= Math.max(1, rises.length)
    let spread = 0
    for (const one of rises) spread += (one.rise - mean) ** 2
    spread = Math.sqrt(spread / Math.max(1, rises.length))
    rises.push({ time, rise })

    const wanted = Math.max(LEAST, mean + 1.5 * spread) * this.#patience(time)
    const begins = rise > wanted && this.#before <= rise
    this.#before = rise
    if (!begins || time - this.#last < REST) return 0
    this.#last = time
    this.#tempo = this.#measure()
    return Math.min(1, 0.35 + rise * 0.7)
  }

  reset(): void {
    this.#past = []
    this.#rises = []
    this.#last = Number.NEGATIVE_INFINITY
    this.#before = 0
    this.#ring.fill(0)
    this.#slot = -1
    this.#tempo = null
  }

  /** Between two beats of a known tempo it takes more to be one. */
  #patience(time: number): number {
    if (this.#tempo === null) return 1
    const beats = ((time - this.#last) * this.#tempo) / 60
    const off = Math.abs(beats - Math.round(beats))
    return beats < 0.85 || (beats < 4 && off > 0.2) ? 1.8 : 1
  }

  #remember(rise: number, time: number): void {
    if (this.#slot < 0) this.#first = time
    const slot = Math.max(0, Math.floor((time - this.#first) * RATE))
    const ring = this.#ring
    const from = this.#slot < 0 ? rise : (ring[this.#slot % ring.length] ?? 0)
    const steps = slot - this.#slot
    for (let i = 1; i <= steps; i++)
      ring[(this.#slot + i) % ring.length] = from + ((rise - from) * i) / steps
    this.#slot = Math.max(slot, this.#slot)
  }

  /** The time after which the rises look most like themselves. */
  #measure(): number | null {
    const ring = this.#ring
    const known = Math.min(ring.length, this.#slot + 1)
    if (known < RATE * 2.5) return null
    const at = (ago: number) => ring[(this.#slot - ago + ring.length * 2) % ring.length] ?? 0
    let mean = 0
    for (let ago = 0; ago < known; ago++) mean += at(ago)
    mean /= known
    const alike = (lag: number) => {
      let sum = 0
      for (let ago = 0; ago + lag < known; ago++) sum += (at(ago) - mean) * (at(ago + lag) - mean)
      return sum / (known - lag)
    }
    const all = alike(0)
    if (all <= 0) return null
    const from = Math.floor((60 / FASTEST) * RATE)
    const to = Math.ceil((60 / SLOWEST) * RATE)
    const found = Array.from({ length: to - from + 3 }, (_, i) => alike(from - 1 + i))
    let best = 0
    let most = 0
    for (let i = 1; i < found.length - 1; i++) {
      const [a = 0, b = 0, c = 0] = [found[i - 1], found[i], found[i + 1]]
      // What repeats after a beat also repeats after two, so a later one has to be clearly better.
      const better = from - 1 + i > (60 / SLOW) * RATE ? 4 : 1.15
      if (b < a || b < c || b <= most * better) continue
      most = b
      const curve = a - 2 * b + c
      best = i + from - 1 + (curve === 0 ? 0 : (0.5 * (a - c)) / curve)
    }
    return most > all * 0.2 ? (60 * RATE) / best : null
  }
}
