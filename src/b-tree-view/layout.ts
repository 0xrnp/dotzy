import { curve, type Point } from '../engine/geometry'
import { curveDown, type Size } from '../picture/geometry'
import type { Plan } from '../picture/stage'
import { arrangeTree } from '../tree-view/layout'
import type { Box } from './tree'

/** The wire that leads to a node from above. */
export const downKey = (id: string) => `down ${id}`
/** The wire that leads to a leaf from the one before it. */
export const nextKey = (id: string) => `next ${id}`
/** What stands there when the tree is empty. */
export const EMPTY = 'empty'

/** Edge of a node, around its keys. */
export const FRAME = 1
/** Below the keys that a search has passed, in front of the frame. */
const UNDER = 5
const AWAY = 3
/** Between neighbours, and between neighbours that a wire joins. */
const GAPS = { loose: 30, tight: 16, looseLinked: 52, tightLinked: 32 }

/** Takes the room of a leaf, so the page does not move when the first key comes. */
const NOTHING: Box = {
  id: EMPTY,
  name: EMPTY,
  parent: null,
  nth: 0,
  depth: 0,
  leaf: true,
  keys: [],
}

export interface BTreeShape {
  boxes: readonly Box[]
  /** Places in every node, also the free ones. */
  capacity: number
  linked: boolean
  /** Wires from above that a search took. They pass the keys that it read first. */
  walked: ReadonlySet<string>
}

/**
 * The trees of all frames, and the one to draw. The leaves keep their row in all of them, because a
 * B-tree grows at its top.
 */
export function arrangeBTree(
  given: BTreeShape,
  others: readonly BTreeShape[],
  key: Size,
  room: number,
): Plan {
  const shape = given.boxes.length > 0 ? given : { ...given, boxes: [NOTHING] }
  const widthOf = ({ keys }: Box, { capacity }: BTreeShape) =>
    Math.max(1, capacity, keys.length) * key.width + 2 * FRAME
  const height = key.height + 2 * FRAME
  const treeOf = (one: BTreeShape, tight: boolean, levels = 0) => {
    const boxes = new Map(one.boxes.map((box) => [box.id, box]))
    const sizes = {
      node: (id: string) => {
        const box = boxes.get(id)
        return { width: box ? widthOf(box, one) : 0, height }
      },
      label: () => ({ width: 0, height: 0 }),
    }
    const gap = one.linked
      ? tight
        ? GAPS.tightLinked
        : GAPS.looseLinked
      : tight
        ? GAPS.tight
        : GAPS.loose
    return arrangeTree(
      one.boxes.map(({ id, parent }) => ({ id, parent, side: null })),
      levels,
      sizes,
      room,
      gap,
    )
  }
  // Decided for all frames at once, or every node would move when the tree gets wider.
  const tight = others.some((one) => treeOf(one, false).width > room)
  const levels = Math.max(
    1,
    ...[shape, ...others].map(({ boxes }) =>
      boxes.reduce((most, { depth }) => Math.max(most, depth + 1), 0),
    ),
  )
  const tree = treeOf(shape, tight, levels)
  const ys = [...tree.nodes.values()].map(([, y]) => y)
  // As far below the lowest row as there is above the first one.
  const down =
    tree.height - ys.reduce((a, b) => Math.max(a, b)) - ys.reduce((a, b) => Math.min(a, b))

  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const labels = new Map<string, Point>()
  const parents = new Map(shape.boxes.map((box) => [box.id, box]))
  let before: { x: number; y: number } | undefined
  for (const box of shape.boxes) {
    const [x, above] = tree.nodes.get(box.id) ?? [0, 0]
    const y = above + down
    const width = widthOf(box, shape)
    nodes.set(box.id, [x, y])
    box.keys.forEach(({ id }, i) => {
      nodes.set(id, [x - width / 2 + FRAME + (i + 0.5) * key.width, y])
    })

    const parent = box.parent === null ? undefined : parents.get(box.parent)
    const [px, py] = parent ? (nodes.get(parent.id) ?? [0, 0]) : [0, 0]
    if (parent) {
      const left = px - widthOf(parent, shape) / 2 + FRAME
      const last = Math.max(1, parent.keys.length)
      const at = Math.min(box.nth, last)
      // Between two keys. The outer ones stay clear of the corners.
      const from = left + at * key.width + (at === 0 ? AWAY : at === last ? -AWAY : 0)
      const isWalked = shape.walked.has(downKey(box.id))
      const start = py + height / 2 + (isWalked ? UNDER : AWAY)
      const way = curveDown([from, start], [x, y - height / 2 - AWAY])
      paths.set(downKey(box.id), isWalked && at > 0 ? [[left, start], ...way] : way)
    }

    if (!box.leaf || !shape.linked) continue
    if (before)
      paths.set(
        nextKey(box.id),
        before.y === y
          ? [
              [before.x + AWAY, y],
              [x - width / 2 - AWAY, y],
            ]
          : curve([before.x + AWAY, before.y], [x - width / 2 - AWAY, y]),
      )
    before = { x: x + width / 2, y }
  }
  return { width: tree.width, height: tree.height, nodes, paths, labels }
}
