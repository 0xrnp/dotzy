import { describe, expect, it } from 'vitest'
import { type BTreeFrame, type BTreeKey, type BTreeNode, bTreeFrames } from '.'

/** `([left] key [right])`, so a whole tree fits on a line. */
const draw = (node: BTreeNode | null): string => {
  if (!node) return 'nothing'
  const { keys, children } = node
  if (!children) return `[${keys.join(' ')}]`
  return `(${children.flatMap((child, i) => [draw(child), ...keys.slice(i, i + 1)]).join(' ')})`
}
const trees = (frames: readonly BTreeFrame[]) => frames.map(({ root }) => draw(root))
const nodesOf = (node: BTreeNode): BTreeNode[] => [node, ...(node.children ?? []).flatMap(nodesOf)]
const inOrder = (node: BTreeNode): BTreeKey[] =>
  node.children
    ? node.children.flatMap((child, i) => [...inOrder(child), ...node.keys.slice(i, i + 1)])
    : [...node.keys]
const leavesOf = (node: BTreeNode): BTreeNode[] => node.children?.flatMap(leavesOf) ?? [node]
const depths = (node: BTreeNode): number[] =>
  node.children ? node.children.flatMap(depths).map((depth) => depth + 1) : [0]

/** All numbers below `count`, mixed the same way in every run. */
const mixed = (count: number) =>
  Array.from({ length: count }, (_, i) => i).sort((a, b) => ((a * 71) % 151) - ((b * 71) % 151))

describe('bTreeFrames', () => {
  it('splits full nodes, up to a new root', () => {
    const frames = bTreeFrames({ order: 3, start: [20, 40], insert: [60, 80, 70, 90, 85] })
    expect(trees(frames)).toEqual([
      '[20 40]',
      '[20 40 60]',
      '([20] 40 [60])',
      '([20] 40 [60 80])',
      '([20] 40 [60 70 80])',
      '([20] 40 [60] 70 [80])',
      '([20] 40 [60] 70 [80 90])',
      '([20] 40 [60] 70 [80 85 90])',
      '([20] 40 [60] 70 [80] 85 [90])',
      '(([20] 40 [60]) 70 ([80] 85 [90]))',
    ])
    expect(frames.map(({ nodeMarks }) => nodeMarks?.wrong?.length ?? 0)).toEqual([
      0, 1, 0, 0, 1, 0, 0, 1, 1, 0,
    ])
    expect(frames[8]?.caption).toContain('Now the node above holds one too many.')
    expect(frames[9]?.caption).toContain('70 is the new root')
    expect(frames[9]?.marks).toEqual({ active: [70] })
  })

  it('keeps every key in the leaves of a B+ tree, and sends up copies', () => {
    const frames = bTreeFrames({ order: 3, linked: true, insert: [1, 2, 3, 4, 5] })
    expect(trees(frames)).toEqual([
      'nothing',
      '[1]',
      '[1 2]',
      '[1 2 3]',
      '([1] 2 [2 3])',
      '([1] 2 [2 3 4])',
      '([1] 2 [2] 3 [3 4])',
      '([1] 2 [2] 3 [3 4 5])',
      '([1] 2 [2] 3 [3] 4 [4 5])',
      // Not a leaf, so its middle key moves and leaves no copy.
      '(([1] 2 [2]) 3 ([3] 4 [4 5]))',
    ])
    expect(frames.every(({ linked }) => linked)).toBe(true)
    expect(frames[4]?.caption).toContain('A copy of 2')
    expect(frames[9]?.caption).not.toContain('copy')
  })

  it.each([
    [3, false],
    [4, false],
    [7, false],
    [3, true],
    [4, true],
    [6, true],
  ])('makes a right tree of order %i, linked: %s', (order, linked) => {
    const { root } = bTreeFrames({ order, linked, insert: mixed(150) }).at(-1) ?? {}
    if (!root) throw new Error('no tree')
    const all = Array.from({ length: 150 }, (_, i) => i)
    expect(linked ? leavesOf(root).flatMap(({ keys }) => keys) : inOrder(root)).toEqual(all)
    expect(new Set(depths(root)).size).toBe(1)
    const nodes = nodesOf(root)
    expect(new Set(nodes.map(({ id }) => id)).size).toBe(nodes.length)
    for (const { keys, children } of nodes) {
      expect(keys.length).toBeGreaterThan(0)
      expect(keys.length).toBeLessThan(order)
      if (children) expect(children).toHaveLength(keys.length + 1)
    }
    for (const key of [0, 74, 149]) {
      const found = bTreeFrames({ order, linked, start: mixed(150), find: key }).at(-1)
      expect(found?.caption).toMatch(new RegExp(`^Here is ${key}\\.`))
    }
  })

  it('keeps the ids of what stays, and leaves earlier frames as they were', () => {
    const frames = bTreeFrames({ order: 3, insert: [1, 2, 3] })
    const [, one, two, full, split] = frames
    expect(one?.root?.id).toBe(two?.root?.id)
    expect(split?.root?.children?.[0]?.id).toBe(full?.root?.id)
    expect(full?.root?.keys).toEqual([1, 2, 3])
    expect(JSON.parse(JSON.stringify(frames))).toEqual(frames)
  })

  it('looks a key up one node at a time', () => {
    const tree = { order: 3, start: [20, 40, 60, 80, 70, 90, 85] }
    const search = (find: BTreeKey, linked = false) =>
      bTreeFrames({ ...tree, linked, find })
        .slice(1)
        .map(({ caption, path }) => `${path?.length}: ${caption}`)
    expect(search(80)).toEqual([
      '1: 80 is more than 70, so take the last wire.',
      '2: 80 is less than 85, so take the first wire.',
      '3: Here is 80. It took 3 nodes.',
    ])
    expect(search(70)).toEqual(['1: Here is 70. It took 1 node.'])
    expect(search(50).at(-1)).toBe(
      '3: 50 is not here, and it can be nowhere else. So it is not in the tree.',
    )
    const copy = search(60, true)
    expect(copy.some((text) => text.includes('This 60 only shows the way.'))).toBe(true)
    expect(copy.at(-1)).toMatch(/: Here is 60\./)
  })

  it('takes words, keys that are there already, and what makes no sense', () => {
    const frames = bTreeFrames({ order: 4, insert: ['pear', 'fig', 'pear', 'kiwi'] })
    expect(trees(frames).at(-1)).toBe('[fig kiwi pear]')
    expect(frames[3]?.caption).toBe('pear is in the tree already, so nothing changes.')
    expect(bTreeFrames({ order: Number.NaN, insert: [1, Number.NaN, 2] })).toHaveLength(3)
    expect(bTreeFrames({ order: 1, insert: [] })[0]?.capacity).toBe(2)
    expect(bTreeFrames({ order: 3, find: 1 }).at(-1)?.caption).toContain('not in the tree')
    const said = bTreeFrames({ order: 3, insert: [1], sentences: { put: (key) => `Rein: ${key}` } })
    expect(said[1]?.caption).toBe('Rein: 1')
  })
})
