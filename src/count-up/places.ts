/** A digit, or a sign between or around the digits. */
export interface Place {
  /** Stays the same while the number gets longer or shorter, so a unit stays a unit. */
  key: string
  text: string
  /** From 0 to 9 in any script. A sign has none. */
  digit?: number | undefined
  /** Counts from the right, for digits before the point. */
  rank?: number | undefined
  /** It was there before and is folded away. */
  gone?: boolean | undefined
}

export function placesOf(formatter: Intl.NumberFormat, value: number): Place[] {
  const { numberingSystem } = formatter.resolvedOptions()
  const plain = new Intl.NumberFormat(`en-u-nu-${numberingSystem}`)
  const digits = new Map(Array.from({ length: 10 }, (_, n) => [plain.format(n), n]))
  const parts = formatter.formatToParts(value)
  let whole = parts.reduce(
    (sum, { type, value: text }) => sum + (type === 'integer' ? [...text].length : 0),
    0,
  )
  let after = 0
  const seen = new Map<string, number>()
  return parts.flatMap(({ type, value: text }): Place[] => {
    if (type === 'integer')
      return [...text].map((char) => {
        whole -= 1
        return { key: `whole ${whole}`, text: char, digit: digits.get(char), rank: whole }
      })
    if (type === 'fraction')
      return [...text].map((char) => {
        after += 1
        return { key: `after ${after}`, text: char, digit: digits.get(char) }
      })
    if (type === 'group') return [{ key: `group ${whole}`, text }]
    // Two of a kind, such as the spaces in some languages.
    const count = (seen.get(type) ?? 0) + 1
    seen.set(type, count)
    return [{ key: `${type} ${count}`, text }]
  })
}

const isWhole = ({ key }: Place) => key.startsWith('whole') || key.startsWith('group')
const isAfter = ({ key }: Place) => key.startsWith('after') || key.startsWith('decimal')

/** Places that the number no longer has stay for a while, so that it gets narrower in peace. */
export function withGone(now: readonly Place[], before: readonly Place[]): Place[] {
  const keys = new Set(now.map(({ key }) => key))
  const gone = before.filter(({ key }) => !keys.has(key)).map((one) => ({ ...one, gone: true }))
  if (gone.length === 0) return [...now]
  const first = now.findIndex(isWhole)
  if (first < 0) return [...now]
  const last = now.findLastIndex((one) => isWhole(one) || isAfter(one))
  return [
    ...now.slice(0, first),
    ...gone.filter(isWhole),
    ...now.slice(first, last + 1),
    ...gone.filter(isAfter),
    ...now.slice(last + 1),
  ]
}
