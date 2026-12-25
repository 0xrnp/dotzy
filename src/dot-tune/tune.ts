export interface TuneNote {
  /** Where it begins, counted from 0. */
  step: number
  /** The key of a piano, as in MIDI: 60 is the C in the middle, and each key is one more. */
  note: number
  /** How many steps it sounds. */
  length: number
}

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  /** Five notes that sound well in any order. */
  pentatonic: [0, 2, 4, 7, 9],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
} as const

export type TuneScale = keyof typeof SCALES

export const LOWEST_NOTE = 24
export const HIGHEST_NOTE = 108
const MOST_STEPS = 64

export const stepsOf = (scale: TuneScale): readonly number[] =>
  Object.hasOwn(SCALES, scale) ? SCALES[scale] : SCALES.pentatonic

export const within = (value: number, least: number, most: number, other: number): number =>
  Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : other

export const countSteps = (steps: number): number => Math.round(within(steps, 4, MOST_STEPS, 16))

/** The notes of a scale from the home note up, over two octaves and the home note above them. */
export function scaleNotes(scale: TuneScale, home: number): number[] {
  const from = Math.round(within(home, 36, 84, 60))
  return [
    ...[0, 12].flatMap((octave) => stepsOf(scale).map((step) => from + octave + step)),
    from + 24,
  ]
}

const NAMES = [
  'C',
  'C sharp',
  'D',
  'D sharp',
  'E',
  'F',
  'F sharp',
  'G',
  'G sharp',
  'A',
  'A sharp',
  'B',
]

/** "C 4" for 60. */
export const nameInEnglish = (note: number): string =>
  `${NAMES[((note % 12) + 12) % 12]} ${Math.floor(note / 12) - 1}`

export const sameNote = (a: TuneNote, b: TuneNote): boolean =>
  a.step === b.step && a.note === b.note && a.length === b.length

export const inOrder = (notes: readonly TuneNote[]): TuneNote[] =>
  [...notes].sort((a, b) => a.step - b.step || a.note - b.note)

/** A note as a page gives it, or `null` for what is none. A page may give anything. */
function noteOf(one: unknown): TuneNote | null {
  if (typeof one !== 'object' || one === null) return null
  try {
    const { step, note, length } = one as Partial<Record<keyof TuneNote, unknown>>
    if (typeof step !== 'number' || typeof note !== 'number') return null
    if (!Number.isFinite(step) || !Number.isFinite(note)) return null
    return { step, note, length: typeof length === 'number' ? length : 1 }
  } catch {
    return null
  }
}

/** Where a note is on a board of this many steps, or `null` for one that is beside it. */
function onBoard({ step, note, length }: TuneNote, steps: number): TuneNote | null {
  const at = Math.round(step)
  const key = Math.round(note)
  if (at < 0 || at >= steps || key < LOWEST_NOTE || key > HIGHEST_NOTE) return null
  return { step: at, note: key, length: Math.round(within(length, 1, steps - at, 1)) }
}

/** What can be drawn and played of what a page gives. Two of the same pitch never overlap. */
export function readTune(value: unknown, steps: number): TuneNote[] {
  if (!Array.isArray(value)) return []
  const read: TuneNote[] = []
  // Nobody hears more, and a page may give anything.
  for (const one of value.slice(0, 2000)) {
    const note = noteOf(one)
    const placed = note && onBoard(note, steps)
    if (placed) read.push(placed)
  }
  const free = new Map<number, TuneNote>()
  return inOrder(read).filter((one) => {
    const before = free.get(one.note)
    if (before && before.step === one.step) return false
    if (before) before.length = Math.min(before.length, one.step - before.step)
    free.set(one.note, one)
    return true
  })
}

/**
 * The tune of the board, and with it what the page gave and the board has no room for: notes beside
 * it, and the ends of those that are longer. A page with 32 steps of music gets them all back.
 */
export function withRest(tune: readonly TuneNote[], value: unknown, steps: number): TuneNote[] {
  if (!Array.isArray(value)) return [...tune]
  const beside: TuneNote[] = []
  const longer = new Map<string, number>()
  for (const one of value) {
    const note = noteOf(one)
    if (!note) continue
    const placed = onBoard(note, steps)
    if (!placed) beside.push(note)
    else if (Number.isFinite(note.length) && placed.step + note.length > steps)
      longer.set(`${placed.step} ${placed.note}`, note.length)
  }
  const back = tune.map((one) => {
    const length = longer.get(`${one.step} ${one.note}`)
    return length !== undefined && one.step + one.length === steps ? { ...one, length } : one
  })
  return inOrder([...back, ...beside])
}

/** Whether `next` would cover another note of the same pitch than `old`. */
export const covers = (tune: readonly TuneNote[], old: TuneNote | null, next: TuneNote): boolean =>
  tune.some(
    (one) =>
      one !== old &&
      one.note === next.note &&
      one.step < next.step + next.length &&
      one.step + one.length > next.step,
  )

/** The note that sounds there. */
export const noteAt = (tune: readonly TuneNote[], step: number, note: number) =>
  tune.find((one) => one.note === note && step >= one.step && step < one.step + one.length)

/** Puts `next` in the place of `old`, and makes room for it among notes of the same pitch. */
export function put(tune: readonly TuneNote[], old: TuneNote | null, next: TuneNote): TuneNote[] {
  const end = next.step + next.length
  const others = tune.flatMap((one) => {
    if (one === old) return []
    if (one.note !== next.note || one.step >= end || one.step + one.length <= next.step)
      return [one]
    // One that began before is cut short, and one that is covered goes.
    return one.step < next.step ? [{ ...one, length: next.step - one.step }] : []
  })
  return inOrder([...others, next])
}
