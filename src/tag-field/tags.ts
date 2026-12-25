/** Two texts that people take for the same tag. */
export const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

/** Without empty ones and without the second of two. */
export function distinct(tags: readonly string[]): string[] {
  const kept: string[] = []
  for (const tag of tags) if (tag && !kept.some((one) => same(one, tag))) kept.push(tag)
  return kept
}

const BREAK = /[,;\n\r\t]/

export const isList = (text: string) => BREAK.test(text)

/** The parts of a typed or pasted list, without the space around them. */
export const partsOf = (text: string) =>
  text
    .normalize()
    .split(BREAK)
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter(Boolean)

/** What is finished in a text that is being typed, and what is still being typed. */
export function typedParts(text: string): readonly [done: string, rest: string] {
  const at = text.search(/[,;\n\r\t][^,;\n\r\t]*$/)
  return at < 0 ? ['', text] : [text.slice(0, at + 1), text.slice(at + 1).trimStart()]
}

export interface Sorted {
  added: string[]
  /** Already there, or twice in the same list. */
  known: string[]
  /** Refused, with the reason for the first of them. */
  refused: string[]
  reason: string | undefined
}

export function sortOut(
  parts: readonly string[],
  tags: readonly string[],
  refuse: (tag: string, count: number) => string | undefined,
): Sorted {
  const sorted: Sorted = { added: [], known: [], refused: [], reason: undefined }
  for (const part of parts) {
    const all = [...tags, ...sorted.added]
    const twin = all.find((tag) => same(tag, part))
    if (twin !== undefined) {
      sorted.known.push(twin)
      continue
    }
    const reason = refuse(part, all.length)
    if (reason === undefined) sorted.added.push(part)
    else {
      sorted.refused.push(part)
      sorted.reason ??= reason
    }
  }
  return sorted
}
