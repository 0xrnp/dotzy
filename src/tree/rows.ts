export interface TreeItem {
  /** Unique in the whole tree. */
  id: string
  label: string
  children?: readonly TreeItem[] | undefined
  /** Has children that `loadChildren` fetches the first time it is opened. */
  lazy?: boolean | undefined
  /** Can be reached and opened, but not selected. */
  disabled?: boolean | undefined
}

/** What became of asking for an item's children. */
export type Loaded = readonly TreeItem[] | 'loading' | 'failed'

/** A piece of wire beside a row. A lit one is on the way to the selected item. */
export type Rail = 'none' | 'line' | 'lit'

export interface TreeRow {
  item: TreeItem
  /** `loading` and `failed` stand where children would be, and belong to `item`. */
  kind: 'item' | 'loading' | 'failed'
  level: number
  position: number
  siblings: number
  parent: string | null
  open: boolean | undefined
  /** The wires of its ancestors, passing by, from the outside in. */
  passing: readonly { level: number; rail: Rail }[]
  /** Its own wire: from above, on to the next sibling, and across to its label. */
  up: Rail
  down: Rail
  across: Rail
}

export function childrenOf(item: TreeItem, loaded: ReadonlyMap<string, Loaded>) {
  const own = item.children ?? loaded.get(item.id)
  return Array.isArray(own) ? (own as readonly TreeItem[]) : undefined
}

/** The ids from a top item down to `id`. */
function pathTo(
  items: readonly TreeItem[],
  id: string | null,
  loaded: ReadonlyMap<string, Loaded>,
): Set<string> {
  const find = (among: readonly TreeItem[]): string[] | null => {
    for (const item of among) {
      if (item.id === id) return [item.id]
      const below = find(childrenOf(item, loaded) ?? [])
      if (below) return [item.id, ...below]
    }
    return null
  }
  return new Set(id === null ? [] : find(items))
}

/** The rows that can be seen, from top to bottom. */
export function visibleRows(
  items: readonly TreeItem[],
  expanded: ReadonlySet<string>,
  selected: string | null,
  loaded: ReadonlyMap<string, Loaded>,
): TreeRow[] {
  const path = pathTo(items, selected, loaded)
  const rows: TreeRow[] = []

  const walk = (
    among: readonly TreeItem[],
    level: number,
    parent: string | null,
    passing: TreeRow['passing'],
  ) => {
    const way = among.findIndex((item) => path.has(item.id))
    among.forEach((item, i) => {
      const top = level === 1
      const down: Rail = top || i === among.length - 1 ? 'none' : i < way ? 'lit' : 'line'
      const children = childrenOf(item, loaded)
      const state = loaded.get(item.id)
      const unknown = item.lazy === true && children === undefined
      const open = unknown || children?.length ? expanded.has(item.id) : undefined
      rows.push({
        item,
        kind: 'item',
        level,
        position: i + 1,
        siblings: among.length,
        parent,
        open,
        passing,
        up: top ? 'none' : i <= way ? 'lit' : 'line',
        down,
        across: top ? 'none' : i === way ? 'lit' : 'line',
      })
      if (!open) return
      const below = top ? [] : [...passing, { level, rail: down }]
      if (children) {
        walk(children, level + 1, item.id, below)
        return
      }
      rows.push({
        item,
        kind: state === 'failed' ? 'failed' : 'loading',
        level: level + 1,
        position: 1,
        siblings: 1,
        parent: item.id,
        open: undefined,
        passing: below,
        up: 'line',
        down: 'none',
        across: 'none',
      })
    })
  }
  walk(items, 1, null, [])
  return rows
}
