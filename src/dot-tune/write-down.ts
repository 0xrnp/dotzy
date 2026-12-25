import { stepsOf, type TuneNote, type TuneScale } from './tune'

/** What was heard at one moment. */
export interface HeardAt {
  /** In seconds. */
  time: number
  /** The key of a piano with a fraction, or `null` where nobody sang. */
  key: number | null
  loud: number
}

/** One tone that was sung. */
export interface Sung {
  from: number
  to: number
  key: number
}

/** Seconds that a tone may break off, as between two readings, and still be the same one. */
const BREATH = 0.07
/** Shorter is a slip on the way to the next tone. */
const SHORTEST = 0.085
/** What it costs to leave a pitch: as much as this many keys beside it for one reading. */
const LEAVES = 2.5
/** Keys beside a pitch that count at the most, because a wrong reading can be anywhere. */
const FARTHEST = 1.5
/** Pitches that are tried for each key. */
const PARTS = 4
/** Keys between two tones that are taken for one. */
const SAME = 0.6

const middleOf = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[sorted.length >> 1] ?? 0
}

/**
 * Which pitch each reading belongs to, when leaving one costs something. A voice that swings around
 * a tone would have to leave it all the time, and one that goes to the next tone does it once. The
 * cheapest way through all readings is the tune.
 */
function pitchesOf(keys: readonly number[]): number[] {
  const low = keys.reduce((least, key) => Math.min(least, key), Number.POSITIVE_INFINITY)
  const high = keys.reduce((most, key) => Math.max(most, key), Number.NEGATIVE_INFINITY)
  const count = Math.round((high - low) * PARTS) + 1
  const costs = new Float64Array(count)
  /** For each reading and pitch, the pitch before it. */
  const came = keys.map(() => new Int32Array(count))
  let best = 0
  keys.forEach((key, i) => {
    const change = (costs[best] ?? 0) + LEAVES
    const from = came[i]
    let next = 0
    for (let pitch = 0; pitch < count; pitch++) {
      const stays = costs[pitch] ?? 0
      const beside = Math.min(FARTHEST, Math.abs(key - low - pitch / PARTS))
      const cost = Math.min(stays, change) + beside
      if (from) from[pitch] = stays <= change ? pitch : best
      costs[pitch] = cost
      if (cost < (costs[next] ?? 0)) next = pitch
    }
    best = next
  })
  const pitches: number[] = []
  let pitch = best
  for (let i = keys.length - 1; i >= 0; i--) {
    pitches[i] = low + pitch / PARTS
    pitch = came[i]?.[pitch] ?? pitch
  }
  return pitches
}

/** Finds the tones in a line that wavers, slides and breaks off. */
export function findTones(heard: readonly HeardAt[]): Sung[] {
  const tones: Sung[] = []
  let run: { time: number; key: number; loud: number }[] = []
  const end = () => {
    if (run.length > 0) tones.push(...tonesOf(run))
    run = []
  }
  for (const { time, key, loud } of heard) {
    if (time - (run.at(-1)?.time ?? time) > BREATH) end()
    if (key !== null) run.push({ time, key, loud })
  }
  end()
  return tones
}

/** The tones between two breaths. */
function tonesOf(run: readonly { time: number; key: number; loud: number }[]): Sung[] {
  const pitches = pitchesOf(run.map(({ key }) => key))
  const parts: { from: number; to: number; keys: number[]; begins: boolean }[] = []
  let most = 0
  let dipped = false
  run.forEach(({ time, key, loud }, i) => {
    // "La la" on one tone: it gets much quieter, and then loud again.
    if (loud < most * 0.42) dipped = true
    const again = dipped && loud > most * 0.7
    most = again ? loud : Math.max(loud, most * 0.995)
    if (again) dipped = false
    const now = parts.at(-1)
    if (now && !again && pitches[i] === pitches[i - 1]) {
      now.keys.push(key)
      now.to = time
      return
    }
    parts.push({ from: time, to: time, keys: [key], begins: again })
  })
  const tones: { from: number; to: number; keys: number[] }[] = []
  for (const part of parts) {
    if (part.to - part.from < SHORTEST) continue
    const before = tones.at(-1)
    const near = before && Math.abs(middleOf(before.keys) - middleOf(part.keys)) < SAME
    // One that sinks a little while it is held is still the same.
    if (before && near && !part.begins && part.from - before.to < BREATH) {
      before.keys.push(...part.keys)
      before.to = part.to
    } else tones.push(part)
  }
  return tones.map(({ from, to, keys }) => ({ from, to, key: middleOf(keys) }))
}

const mod = (value: number, by: number) => ((value % by) + by) % by

/** People sing in tune with themselves and not with a piano. How far beside its keys, on average. */
function offsetOf(tones: readonly Sung[]): number {
  let x = 0
  let y = 0
  for (const { key, from, to } of tones) {
    x += Math.cos(2 * Math.PI * key) * (to - from)
    y += Math.sin(2 * Math.PI * key) * (to - from)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}

/** How far the whole tune has to move so that its tones are those of the scale. */
function shiftFor(keys: readonly { key: number; long: number }[], scale: TuneScale, home: number) {
  const inScale = new Set<number>(stepsOf(scale))
  const last = keys.at(-1)?.key ?? home
  let best = 0
  let most = Number.NEGATIVE_INFINITY
  for (let shift = -6; shift <= 6; shift++) {
    let score = -Math.abs(shift) * 0.012
    for (const { key, long } of keys) if (inScale.has(mod(key + shift - home, 12))) score += long
    // A tune likes to end at home.
    if (mod(last + shift - home, 12) === 0) score += 0.06
    if (score > most) {
      most = score
      best = shift
    }
  }
  return best
}

/** The length of one step that the beginnings of the tones fit best. */
function stepFor(tones: readonly Sung[], usual: number, steps: number): number {
  const start = tones[0]?.from ?? 0
  const long = (tones.at(-1)?.to ?? 0) - start
  const last = (tones.at(-1)?.from ?? 0) - start
  let best = usual
  let least = Number.POSITIVE_INFINITY
  for (let step = 0.11; step <= 0.64; step += 0.0025) {
    // More steps than there are would lose the end of the tune.
    if (Math.round(last / step) > steps - 1) continue
    let off = 0
    for (let i = 1; i < tones.length; i++) {
      const gap = ((tones[i]?.from ?? 0) - (tones[i - 1]?.from ?? 0)) / step
      // Two tones in one step would be one of them lost.
      off += gap < 0.5 ? 1 : (gap - Math.round(gap)) ** 2
    }
    off = tones.length > 1 ? off / (tones.length - 1) : 0
    const cost = off + 0.02 * Math.abs(Math.log2(step / usual)) + (long / step > steps ? 0.01 : 0)
    if (cost < least) {
      least = cost
      best = step
    }
  }
  return Number.isFinite(least) ? best : Math.max(usual, last / Math.max(1, steps - 1))
}

export interface WrittenDown {
  notes: TuneNote[]
  /** Seconds of one step, as it was sung. */
  step: number
  /** When each note was sung, for the way from the line to the board. */
  from: readonly number[]
}

/**
 * Writes what was sung on a board: in even steps, and moved as a whole so that it is in the scale
 * and on the board. The tune stays the same, only its key can be another.
 */
export function writeDown(
  tones: readonly Sung[],
  board: { steps: number; usual: number; scale: TuneScale; home: number; rows: readonly number[] },
): WrittenDown {
  const { steps, usual, scale, home, rows } = board
  if (tones.length === 0 || rows.length === 0) return { notes: [], step: usual, from: [] }
  const beside = offsetOf(tones)
  const keys = tones.map(({ key, from, to }) => ({
    key: Math.round(key - beside),
    long: to - from,
  }))
  const all = keys.reduce((sum, { long }) => sum + long, 0) || 1
  const shares = keys.map(({ key, long }) => ({ key, long: long / all }))
  const shift = shiftFor(shares, scale, home)
  const low = rows[0] ?? home
  const high = rows.at(-1) ?? home
  // The octave in which most of it is on the board.
  let octave = 0
  let least = Number.POSITIVE_INFINITY
  for (let up = -60; up <= 60; up += 12) {
    let outside = Math.abs(up) * 0.0001
    for (const { key, long } of shares) {
      const at = key + shift + up
      outside += long * Math.max(0, low - at, at - high)
    }
    if (outside < least) {
      least = outside
      octave = up
    }
  }
  const step = stepFor(tones, usual, steps)
  const start = tones[0]?.from ?? 0
  const notes: TuneNote[] = []
  const from: number[] = []
  tones.forEach((tone, i) => {
    const at = Math.round((tone.from - start) / step)
    if (at >= steps) return
    let key = (keys[i]?.key ?? home) + shift + octave
    while (key < low) key += 12
    while (key > high) key -= 12
    let note = rows[0] ?? key
    for (const row of rows) if (Math.abs(row - key) < Math.abs(note - key)) note = row
    const length = Math.max(1, Math.round((tone.to - tone.from) / step))
    const before = notes.at(-1)
    // One voice sings one tone at a time.
    if (before && at <= before.step) return
    if (before) before.length = Math.min(before.length, at - before.step)
    notes.push({ step: at, note, length: Math.min(length, steps - at) })
    from.push(tone.from)
  })
  return { notes, step, from }
}
