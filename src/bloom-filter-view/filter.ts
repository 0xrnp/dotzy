import { placeOf } from '../hash-ring/hash'

export interface FilterSize {
  /** Places in the row of bits. */
  bits: number
  /** Hash functions, and so places for each word. */
  hashes: number
}

/** The places of a word, one for each hash function. Two of them can be the same. */
export const placesOf = (word: string, { bits, hashes }: FilterSize): number[] =>
  Array.from({ length: hashes }, (_, i) => Math.floor((placeOf(`${i} ${word}`) / 360) * bits))

/** The places that are 1 when these words are in. */
export const onAfter = (words: readonly string[], size: FilterSize): ReadonlySet<number> =>
  new Set(words.flatMap((word) => placesOf(word, size)))

const LIMITS = { bits: [2, 128], hashes: [1, 8] } as const

/** What can be drawn, and what a page should hear about the rest. */
export function readSize(asked: FilterSize): { size: FilterSize; problems: string[] } {
  const problems: string[] = []
  const within = (name: keyof FilterSize, fallback: number) => {
    const [low, high] = LIMITS[name]
    const value = Number.isFinite(asked[name]) ? Math.round(asked[name]) : fallback
    const fitting = Math.min(high, Math.max(low, value))
    if (fitting !== asked[name])
      problems.push(
        `\`${name}\` is ${asked[name]}, but needs a whole number from ${low} to ${high}`,
      )
    return fitting
  }
  return { size: { bits: within('bits', 16), hashes: within('hashes', 3) }, problems }
}
