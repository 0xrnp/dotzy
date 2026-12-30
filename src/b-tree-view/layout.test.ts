import { describe, expect, it } from 'vitest'
import { type BTreeFrame, bTreeFrames } from '.'
import { arrangeBTree, type BTreeShape, downKey, nextKey } from './layout'
import { readTree } from './tree'

const KEY = { width: 40, height: 34 }
const shapeOf = ({ root, linked = false }: BTreeFrame, walked: string[] = []): BTreeShape => ({
  boxes: readTree(root, linked).boxes,
  capacity: 2,
  linked,
  walked: new Set(walked),
})

describe('arrangeBTree', () => {
  const frames = bTreeFrames({ order: 3, insert: [20, 40, 60, 80, 70, 90, 85] })
  const shapes = frames.map((frame) => shapeOf(frame))
  const plans = shapes.map((shape) => arrangeBTree(shape, shapes, KEY, 700))

  it('keeps the leaves on one row in all frames, and grows at the top', () => {
    const rows = plans.map(({ nodes }, i) =>
      (shapes[i]?.boxes ?? []).filter(({ leaf }) => leaf).map(({ id }) => nodes.get(id)?.[1]),
    )
    expect(new Set(rows.flat()).size).toBe(1)
    expect(new Set(plans.map(({ height }) => height)).size).toBe(1)
    for (const { nodes, height } of plans)
      for (const [, y] of nodes.values()) {
        expect(y).toBeGreaterThan(17)
        expect(y).toBeLessThan(height - 17)
      }
  })

  it('puts the keys beside each other in their node, and never two nodes on one place', () => {
    const [shape, plan] = [shapes.at(-1), plans.at(-1)]
    const leaves = shape?.boxes.filter(({ leaf }) => leaf) ?? []
    for (const { id, keys } of shape?.boxes ?? []) {
      const [x = 0, y] = plan?.nodes.get(id) ?? []
      keys.forEach((key, i) => {
        expect(plan?.nodes.get(key.id)).toEqual([x - 41 + 1 + 40 * (i + 0.5), y])
      })
    }
    leaves.slice(1).forEach(({ id }, i) => {
      const [x = 0] = plan?.nodes.get(id) ?? []
      const [before = 0] = plan?.nodes.get(leaves[i]?.id ?? '') ?? []
      expect(x - before).toBeGreaterThanOrEqual(82 + 16)
    })
  })

  it('starts a wire between two keys, and takes it past the keys that a search read', () => {
    const frame = frames.find(({ root }) => root?.keys.join() === '40,70')
    const { boxes } = shapeOf(frame ?? { caption: '', root: null })
    const [root, , middle] = boxes
    if (!frame || !root || !middle) throw new Error('no nodes')
    const at = (walked: string[]) => {
      const plan = arrangeBTree(shapeOf(frame, walked), shapes, KEY, 700)
      const left = (plan.nodes.get(root.id)?.[0] ?? 0) - 40
      return plan.paths.get(downKey(middle.id))?.map(([x]) => x - left) ?? []
    }
    expect(at([])[0]).toBe(40)
    expect(at([downKey(middle.id)]).slice(0, 2)).toEqual([0, 40])
  })

  it('joins the leaves of a B+ tree from left to right', () => {
    const last = bTreeFrames({ order: 3, linked: true, insert: [1, 2, 3, 4, 5, 6] }).at(-1)
    if (!last) throw new Error('no frame')
    const shape = shapeOf(last)
    const plan = arrangeBTree(shape, [shape], KEY, 300)
    const leaves = shape.boxes.filter(({ leaf }) => leaf)
    expect(plan.width).toBeGreaterThan(300)
    expect([...plan.paths.keys()].filter((key) => key.startsWith('next'))).toEqual(
      leaves.slice(1).map(({ id }) => nextKey(id)),
    )
    for (const { id } of leaves.slice(1)) {
      const [from, to] = plan.paths.get(nextKey(id)) ?? []
      expect((to?.[0] ?? 0) - (from?.[0] ?? 0)).toBeGreaterThan(20)
    }
  })

  it('has a place for a tree with nothing in it', () => {
    const empty = shapeOf({ caption: '', root: null })
    expect(arrangeBTree(empty, [empty], KEY, 300).nodes.size).toBe(1)
    const bare = shapeOf({ caption: '', root: { id: 'a', keys: [] } })
    expect(arrangeBTree(bare, [bare], KEY, 300).nodes.size).toBe(1)
  })
})
