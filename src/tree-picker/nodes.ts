import type { TreeItem } from '../tree/rows'

/** What `loadChildren` gave for an item. */
export type Loaded = readonly TreeItem[] | 'failed'
export type Checked = boolean | 'mixed'

export interface Node {
  item: TreeItem
  parent: Node | null
  children: Node[]
  /** Has children that nobody has asked for yet. */
  unknown: boolean
  /** It or something around it is disabled. */
  fixed: boolean
  /** How many leaves there are in it. A leaf counts itself. */
  leaves: number
}

export interface Nodes {
  top: Node[]
  /** From top to bottom, each before what is in it. */
  all: Node[]
  byId: ReadonlyMap<string, Node>
}

const NOTHING: ReadonlyMap<string, Loaded> = new Map()

/** An id that comes a second time is left out, so a tree that contains itself has an end. */
export function readNodes(
  items: readonly TreeItem[],
  loaded: ReadonlyMap<string, Loaded> = NOTHING,
  loads = false,
): Nodes {
  const byId = new Map<string, Node>()
  const all: Node[] = []
  const read = (among: readonly TreeItem[], parent: Node | null) => {
    const nodes: Node[] = []
    for (const item of among) {
      if (byId.has(item.id)) continue
      const answer = loaded.get(item.id)
      const below = item.children ?? (Array.isArray(answer) ? answer : undefined)
      const node: Node = {
        item,
        parent,
        children: [],
        unknown: loads && item.lazy === true && below === undefined,
        fixed: item.disabled === true || parent?.fixed === true,
        leaves: 1,
      }
      byId.set(item.id, node)
      all.push(node)
      nodes.push(node)
      if (!below?.length) continue
      node.children = read(below, node)
      if (node.children.length > 0)
        node.leaves = node.children.reduce((sum, { leaves }) => sum + leaves, 0)
    }
    return nodes
  }
  return { top: read(items, null), all, byId }
}

/** The leaves of a value, in the order of the tree. Ids that the tree does not know come last. */
export function chosenIn({ all, byId }: Nodes, value: readonly string[]): string[] {
  const named = new Set(value)
  const inside = new Set<Node>()
  const leaves: string[] = []
  for (const node of all) {
    if (!named.has(node.item.id) && !(node.parent && inside.has(node.parent))) continue
    inside.add(node)
    if (node.children.length === 0) leaves.push(node.item.id)
  }
  for (const id of named) if (!byId.has(id)) leaves.push(id)
  return leaves
}

/** Whether all, some or none of what is in a node is chosen. */
export function checkedIn({ all }: Nodes, leaves: ReadonlySet<string>): (node: Node) => Checked {
  const counts = new Map<Node, number>()
  // From the bottom, so everything in a node is counted before it.
  for (let i = all.length - 1; i >= 0; i--) {
    const node = all[i] as Node
    const own =
      node.children.length > 0 ? (counts.get(node) ?? 0) : Number(leaves.has(node.item.id))
    counts.set(node, own)
    if (node.parent) counts.set(node.parent, (counts.get(node.parent) ?? 0) + own)
  }
  return (node) => {
    const count = counts.get(node) ?? 0
    return count === 0 ? false : count === node.leaves ? true : 'mixed'
  }
}

/** The fewest ids that say the same as these leaves. */
export function fewestIn(nodes: Nodes, leaves: readonly string[]): string[] {
  const checked = checkedIn(nodes, new Set(leaves))
  const ids: string[] = []
  const read = (among: readonly Node[]) => {
    for (const node of among) {
      const state = checked(node)
      if (state === true) ids.push(node.item.id)
      else if (state === 'mixed') read(node.children)
    }
  }
  read(nodes.top)
  return [...ids, ...leaves.filter((id) => !nodes.byId.has(id))]
}

/**
 * The shortest list that says the same as `value`: an item stands for everything in it. For storing
 * a long choice, or for a rule such as "all of Photos". `TreePicker` takes it as its value too. Ids
 * that are not in `items` stay as they are, at the end.
 */
export function fewestNodes(items: readonly TreeItem[], value: readonly string[]): string[] {
  const nodes = readNodes(items)
  return fewestIn(nodes, chosenIn(nodes, value))
}

/** The way back from `fewestNodes`: every chosen leaf, in the order of the tree. */
export function chosenLeaves(items: readonly TreeItem[], value: readonly string[]): string[] {
  return chosenIn(readNodes(items), value)
}

export interface Found {
  /** What was found, what is around it and what is in it. */
  shown: ReadonlySet<Node>
  /** What has something in it that was found. */
  way: ReadonlySet<Node>
  count: number
}

/** `wanted` is in lower case. */
export function findNodes({ all }: Nodes, wanted: string): Found {
  const shown = new Set<Node>()
  const within = new Set<Node>()
  const way = new Set<Node>()
  const matches = new Set<Node>()
  for (const node of all) {
    const match = node.item.label.toLowerCase().includes(wanted)
    if (match) matches.add(node)
    if (match || (node.parent && within.has(node.parent))) {
      within.add(node)
      shown.add(node)
    }
  }
  for (const match of matches) {
    for (let up = match.parent; up && !way.has(up); up = up.parent) {
      way.add(up)
      shown.add(up)
    }
  }
  return { shown, way, count: matches.size }
}

/** The leaves in a node that a press on it changes. */
export function freeLeaves(node: Node, shown: ReadonlySet<Node> | undefined): string[] {
  if (node.fixed || (shown && !shown.has(node))) return []
  if (node.children.length === 0) return [node.item.id]
  return node.children.flatMap((child) => freeLeaves(child, shown))
}

/** A piece of wire beside a row. A lit one leads to something that is chosen. */
export type Rail = 'none' | 'line' | 'lit'

export interface Row {
  key: string
  node: Node
  /** `loading` and `failed` stand where children would be, and belong to `node`. */
  kind: 'item' | 'loading' | 'failed'
  level: number
  position: number
  siblings: number
  open: boolean | undefined
  checked: Checked
  /** The wires of what is around it, passing by, from the outside in, separated by spaces. */
  passing: string
  up: Rail
  down: Rail
  across: Rail
}

/** The rows that can be seen, from top to bottom. */
export function rowsOf(
  { top }: Nodes,
  checked: (node: Node) => Checked,
  isOpen: (node: Node) => boolean,
  loaded: ReadonlyMap<string, Loaded>,
  shown: ReadonlySet<Node> | undefined,
): Row[] {
  const rows: Row[] = []
  const walk = (among: readonly Node[], level: number, passing: string) => {
    const nodes = shown ? among.filter((node) => shown.has(node)) : among
    const last = nodes.findLastIndex((node) => checked(node) !== false)
    nodes.forEach((node, i) => {
      const inside = level > 1
      const state = checked(node)
      const down: Rail = !inside || i === nodes.length - 1 ? 'none' : i < last ? 'lit' : 'line'
      const open = node.unknown || node.children.length > 0 ? isOpen(node) : undefined
      const { id } = node.item
      rows.push({
        key: `item ${id}`,
        node,
        kind: 'item',
        level,
        position: i + 1,
        siblings: nodes.length,
        open,
        checked: state,
        passing,
        up: !inside ? 'none' : i <= last ? 'lit' : 'line',
        down,
        across: !inside ? 'none' : state === false ? 'line' : 'lit',
      })
      if (!open) return
      const below = inside ? `${passing} ${down}`.trim() : ''
      if (!node.unknown) {
        walk(node.children, level + 1, below)
        return
      }
      const kind = loaded.get(id) === 'failed' ? 'failed' : 'loading'
      rows.push({
        key: `${kind} ${id}`,
        node,
        kind,
        level: level + 1,
        position: 1,
        siblings: 1,
        open: undefined,
        checked: false,
        passing: below,
        up: 'line',
        down: 'none',
        across: 'none',
      })
    })
  }
  walk(top, 1, '')
  return rows
}
