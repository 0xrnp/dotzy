import type { Marks } from '../picture/marks'
import type { Frame } from '../player'
import type { BTreeKey, BTreeNode } from './tree'

/** A key by its value, wherever it stands, or only the one in a certain node. */
export type BTreeSpot = BTreeKey | readonly [node: string, key: BTreeKey]

/**
 * One step, as plain JSON. For example `{ "caption": "25 is between 20 and 40.", "path": ["top"],
 * "root": { "id": "top", "keys": [20, 40], "children": [{ "id": "a", "keys": [10] },
 * { "id": "b", "keys": [25, 30] }, { "id": "c", "keys": [50] }] }, "marks": { "active": [20, 40] } }`.
 */
export interface BTreeFrame extends Frame {
  /** The whole tree in this step. Null is an empty tree. */
  root: BTreeNode | null
  /** Keys that fit in a node. The places that are still free are then drawn as well. */
  capacity?: number | undefined
  /**
   * Joins each leaf to the next one, as in a B+ tree. All keys are then in the leaves, and those
   * above are copies that show the way.
   */
  linked?: boolean | undefined
  /**
   * Ids of the nodes that a search went through, from the root down, and on from leaf to leaf. The
   * wires between them light up, and the last node is `active` unless `nodeMarks` says something else.
   */
  path?: readonly string[] | undefined
  /** Keys that carry a mark. In a B+ tree `["a", 20]` is only the 20 in node `a`. */
  marks?: Marks<BTreeSpot> | undefined
  /** Ids of the nodes that carry a mark. */
  nodeMarks?: Marks<string> | undefined
}

/** What the frames of `bTreeFrames` say. */
export interface BTreeSentences {
  /** Before anything happens. */
  start: (capacity: number, linked: boolean) => string
  /** A key goes into a leaf that has room. */
  put: (key: BTreeKey) => string
  /** A key goes into a leaf that was full. */
  tooMany: (key: BTreeKey, count: number) => string
  /** A node splits. Only a leaf of a B+ tree sends up a copy. */
  split: (key: BTreeKey, copy: boolean) => string
  /** After `split`, when the root did. */
  newRoot: (key: BTreeKey) => string
  /** After `split`, when the node above was full as well. */
  tooManyAbove: string
  /** A key that is to go in stands there already. */
  known: (key: BTreeKey) => string
  /** A search takes the wire between two keys, or before the first or after the last one. */
  between: (key: BTreeKey, low: BTreeKey | undefined, high: BTreeKey | undefined) => string
  found: (key: BTreeKey, nodes: number) => string
  missing: (key: BTreeKey) => string
}

export interface BTreeLesson {
  /** Children that a node has at most. It holds one key less. From 3 up. */
  order: number
  /** Keys that go in one after the other, each with the steps that it takes. */
  insert?: readonly BTreeKey[] | undefined
  /** Keys that are in the tree before the first step. */
  start?: readonly BTreeKey[] | undefined
  /** A key to look up at the end, one node at a time. */
  find?: BTreeKey | undefined
  /** Makes a B+ tree, with all keys in leaves that lead to the next one. */
  linked?: boolean | undefined
  /** Other sentences, or another language. */
  sentences?: Partial<BTreeSentences> | undefined
}

const ENGLISH: BTreeSentences = {
  start: (capacity, linked) =>
    linked
      ? `A node holds up to ${capacity} keys. All keys are in the leaves, and the copies above them only show the way.`
      : `A node holds up to ${capacity} keys. The wire between two keys leads to everything that is between them in size.`,
  put: (key) => `${key} belongs in this leaf, and there is room for it.`,
  tooMany: (key, count) =>
    `${key} belongs in this leaf, but now it holds ${count} keys. That is one too many.`,
  split: (key, copy) =>
    copy
      ? `So the leaf splits into two. A copy of ${key}, the first key on the right, goes up to show the way.`
      : `So the node splits. ${key} is in the middle and goes up. What was on each side of it is now a node of its own.`,
  newRoot: (key) =>
    `There was nothing above, so ${key} is the new root. The tree is one level higher, and all leaves are still equally deep.`,
  tooManyAbove: 'Now the node above holds one too many.',
  known: (key) => `${key} is in the tree already, so nothing changes.`,
  between: (key, low, high) => {
    if (low === undefined) return `${key} is less than ${high}, so take the first wire.`
    if (low === key) return `This ${key} only shows the way. The leaf with ${key} is on its right.`
    if (high === undefined) return `${key} is more than ${low}, so take the last wire.`
    return `${key} is between ${low} and ${high}, so take the wire between them.`
  },
  found: (key, nodes) => `Here is ${key}. It took ${nodes} ${nodes === 1 ? 'node' : 'nodes'}.`,
  missing: (key) => `${key} is not here, and it can be nowhere else. So it is not in the tree.`,
}

/** Numbers by size, everything else by its letters. */
const compare = (a: BTreeKey, b: BTreeKey): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  const [one, other] = [String(a), String(b)]
  return one < other ? -1 : one > other ? 1 : 0
}
const isKey = (key: BTreeKey | undefined): key is BTreeKey =>
  key !== undefined && !Number.isNaN(key)

/** Which child leads to a key. In a B+ tree a key that is equal is on the right. */
const childFor = (keys: readonly BTreeKey[], key: BTreeKey) => {
  const at = keys.findIndex((one) => compare(key, one) < 0)
  return at < 0 ? keys.length : at
}

/** The tree with another node at the end of `route`. All that is not on the way stays the same. */
function put(root: BTreeNode, route: readonly number[], node: BTreeNode): BTreeNode {
  const [first, ...rest] = route
  if (first === undefined) return node
  return {
    ...root,
    children: (root.children ?? []).map((child, i) =>
      i === first ? put(child, rest, node) : child,
    ),
  }
}

/**
 * Makes the frames of a lesson: keys go into a B-tree or a B+ tree one by one, full nodes split, and
 * a search finds its way.
 */
export function bTreeFrames({
  order,
  insert = [],
  start = [],
  find,
  linked = false,
  sentences,
}: BTreeLesson): BTreeFrame[] {
  const say = { ...ENGLISH, ...sentences }
  const capacity = Math.max(3, Math.floor(order) || 3) - 1
  let frames: BTreeFrame[] = []
  let root: BTreeNode | null = null
  let count = 0
  const newId = () => `n${++count}`
  const show = (caption: string, more: Partial<BTreeFrame> = {}) => {
    frames.push({ caption, root, capacity, ...(linked ? { linked } : {}), ...more })
  }

  /** The nodes on the way to a key, and which child each of them takes. */
  const wayTo = (key: BTreeKey) => {
    const nodes: BTreeNode[] = []
    const route: number[] = []
    let node = root
    while (node) {
      nodes.push(node)
      const { keys, children = [] } = node
      if (children.length === 0 || (!linked && keys.some((one) => compare(one, key) === 0))) break
      const at = childFor(keys, key)
      route.push(at)
      node = children[at] ?? null
    }
    return { nodes, route }
  }

  const add = (key: BTreeKey) => {
    const { nodes, route } = wayTo(key)
    const path = nodes.map(({ id }) => id)
    const leaf = nodes.at(-1) ?? { id: newId(), keys: [] }
    if (leaf.keys.some((one) => compare(one, key) === 0)) {
      show(say.known(key), { path, marks: { active: [linked ? [leaf.id, key] : key] } })
      return
    }
    let full: BTreeNode = { ...leaf, keys: [...leaf.keys, key].sort(compare) }
    root = root ? put(root, route, full) : full
    const isFull = full.keys.length > capacity
    show(isFull ? say.tooMany(key, full.keys.length) : say.put(key), {
      path: path.length > 0 ? path : [full.id],
      marks: { active: [linked ? [leaf.id, key] : key] },
      ...(isFull ? { nodeMarks: { wrong: [leaf.id] } } : {}),
    })

    // Up from the leaf, for as long as the node above was full as well.
    while (full.keys.length > capacity) {
      const { id, keys, children = [] }: BTreeNode = full
      const middle = keys.length >> 1
      const up = keys[middle]
      if (up === undefined) return
      const copy: boolean = linked && children.length === 0
      const parts: BTreeNode[] = [
        { id, keys: keys.slice(0, middle) },
        { id: newId(), keys: keys.slice(copy ? middle : middle + 1) },
      ]
      const [left, right] = parts.map((part, i) =>
        children.length === 0
          ? part
          : {
              ...part,
              children: i === 0 ? children.slice(0, middle + 1) : children.slice(middle + 1),
            },
      )
      if (!left || !right) return
      const at = route.pop()
      const above: BTreeNode | undefined = nodes[route.length]
      if (at === undefined || !above) {
        root = { id: newId(), keys: [up], children: [left, right] }
        show(`${say.split(up, copy)} ${say.newRoot(up)}`, {
          marks: { active: [linked ? [root.id, up] : up] },
        })
        return
      }
      full = {
        ...above,
        keys: above.keys.toSpliced(at, 0, up),
        children: (above.children ?? []).toSpliced(at, 1, left, right),
      }
      root = put(root as BTreeNode, route, full)
      const isFullAbove = full.keys.length > capacity
      show(`${say.split(up, copy)}${isFullAbove ? ` ${say.tooManyAbove}` : ''}`, {
        marks: { active: [linked ? [above.id, up] : up] },
        ...(isFullAbove ? { nodeMarks: { wrong: [above.id] } } : {}),
      })
    }
  }

  const search = (key: BTreeKey) => {
    const { nodes, route } = wayTo(key)
    nodes.forEach(({ id, keys }, i) => {
      const path = nodes.slice(0, i + 1).map((node) => node.id)
      const at = route[i]
      if (at === undefined) {
        const own = keys.find((one) => compare(one, key) === 0)
        if (own === undefined) show(say.missing(key), { path })
        else show(say.found(key, i + 1), { path, marks: { active: [linked ? [id, own] : own] } })
        return
      }
      const beside = [keys[at - 1], keys[at]]
      show(say.between(key, beside[0], beside[1]), {
        path,
        marks: { active: beside.filter(isKey).map((one) => (linked ? [id, one] : one)) },
      })
    })
    if (nodes.length === 0) show(say.missing(key))
  }

  for (const key of start.filter(isKey)) add(key)
  frames = []
  show(say.start(capacity, linked))
  for (const key of insert.filter(isKey)) add(key)
  if (isKey(find)) search(find)
  return frames
}
