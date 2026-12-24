export interface CommandItem {
  id: string
  label: string
  group?: string | undefined
  /** More words that should find it. Not shown. */
  keywords?: readonly string[] | undefined
  /** Shown beside the label. It is text only and binds no key. */
  shortcut?: string | undefined
  disabled?: boolean | undefined
  /** A returned promise is not awaited: the menu closes and the app owns the result. */
  onSelect: () => unknown
}

export interface CommandGroup {
  value: string
  items: CommandItem[]
}

// Only the Latin, Greek and Cyrillic accent block. Marks in scripts such as Devanagari are letters.
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Lower is better, and undefined does not match. */
function rank(item: CommandItem, query: string): number | undefined {
  const label = fold(item.label)
  const keywords = item.keywords?.map(fold) ?? []
  const startsWord = (text: string) => text.split(/[\s\-_/.:]+/).some((w) => w.startsWith(query))
  if (label.startsWith(query)) return 0
  if (startsWord(label)) return 1
  if (keywords.some((k) => k.startsWith(query))) return 2
  if (label.includes(query)) return 3
  if (keywords.some((k) => k.includes(query))) return 4
  return undefined
}

/** Matching items, best first, gathered by group. The group with the best match leads. */
export function search(items: readonly CommandItem[], query: string): CommandGroup[] {
  const wanted = fold(query.trim())
  const found = items.flatMap((item) => {
    const score = wanted ? rank(item, wanted) : 0
    return score === undefined ? [] : [{ item, score }]
  })
  found.sort((a, b) => a.score - b.score)
  const groups = new Map<string, CommandItem[]>()
  for (const { item } of found) {
    const name = item.group ?? ''
    const group = groups.get(name)
    if (group) group.push(item)
    else groups.set(name, [item])
  }
  return [...groups].map(([value, grouped]) => ({ value, items: grouped }))
}
