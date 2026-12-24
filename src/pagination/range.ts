export type PageSlot = number | 'before' | 'after'

const run = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i)

/**
 * The pages to offer. With a known count the number of slots stays the same as the page changes,
 * so the buttons do not move under the pointer. A gap always stands for two pages or more.
 */
export function pageSlots(
  page: number,
  count: number | undefined,
  hasNext: boolean,
  siblings: number,
): PageSlot[] {
  if (count === undefined) {
    const from = Math.max(1, page - siblings)
    const start: PageSlot[] = from > 2 ? [1, 'before'] : run(1, from - 1)
    return [...start, ...run(from, page), ...(hasNext ? (['after'] as const) : [])]
  }
  const slots = 2 * siblings + 5
  if (count <= slots) return run(1, count)
  if (page <= siblings + 3) return [...run(1, slots - 2), 'after', count]
  if (page >= count - siblings - 2) return [1, 'before', ...run(count - slots + 3, count)]
  return [1, 'before', ...run(page - siblings, page + siblings), 'after', count]
}
