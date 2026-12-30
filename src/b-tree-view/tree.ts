export type BTreeKey = string | number

export interface BTreeNode {
  /** Tells which node is the same one in the next frame, so that it moves there. */
  id: string
  /** From the smallest to the largest. */
  keys: readonly BTreeKey[]
  /** From left to right, one more than there are keys. A leaf has none. */
  children?: readonly BTreeNode[] | undefined
}

/** One node of a tree, flat. Parents come before their children, and children from left to right. */
export interface Box {
  /** Its id, with a number after it when another node has the same one. */
  id: string
  /** The id that it asked for. */
  name: string
  parent: string | null
  /** Which child of its parent it is, from 0. */
  nth: number
  depth: number
  leaf: boolean
  keys: readonly {
    /** Tells which key is the same one in the next frame. */
    id: string
    value: BTreeKey
  }[]
}

export interface Read {
  boxes: Box[]
  problems: string[]
}

/**
 * Lays a tree out flat. In a tree with `linked` leaves the nodes above hold copies of keys, and
 * a copy is another key than the one in the leaf.
 */
export function readTree(root: BTreeNode | null | undefined, linked = false): Read {
  const boxes: Box[] = []
  const problems = new Set<string>()
  const taken = new Map<string, number>()
  const own = (name: string) => {
    const nth = (taken.get(name) ?? 0) + 1
    taken.set(name, nth)
    return nth > 1 ? `${name} (${nth})` : name
  }
  const visit = (node: BTreeNode, above: Box | null, nth: number, over: readonly BTreeNode[]) => {
    const { keys = [], children = [] } = node
    const name = String(node.id)
    const id = own(`node ${name}`)
    if (id !== `node ${name}`) problems.add(`there is more than one node "${name}"`)
    const leaf = children.length === 0
    if (!leaf && children.length !== keys.length + 1)
      problems.add(
        `node "${name}" has ${keys.length} keys, so it needs ${keys.length + 1} children and not ${children.length}`,
      )
    const box: Box = {
      id,
      name,
      parent: above?.id ?? null,
      nth,
      depth: above ? above.depth + 1 : 0,
      leaf,
      keys: keys.map((value) => {
        const key = `${linked && !leaf ? 'copy' : 'key'} ${value}`
        const id = own(key)
        if (id !== key) problems.add(`key "${value}" is in the tree more than once`)
        return { id, value }
      }),
    }
    boxes.push(box)
    const path = [...over, node]
    children.forEach((child, i) => {
      if (path.includes(child)) problems.add(`node "${child.id}" is below itself`)
      else visit(child, box, i, path)
    })
  }
  if (root) visit(root, null, 0, [])
  return { boxes, problems: [...problems] }
}
