import type { Point } from '../engine/geometry'
import { curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

/** One node of a tree, flat. Parents come before their children, and children from left to right. */
export interface Twig {
  id: string
  parent: string | null
  /** Set for the only child of a binary node, which must not hang straight down. */
  side: 'left' | 'right' | null
}

/** Space between two neighbours, also when they have different parents. */
export const TIGHT = 14
export const LOOSE = 56
/** Space between the bottom of a level and the top of the next one. */
const DROP = 54
/** Height of a level that has no nodes yet. */
const MISSING = 18
/** Room for badges, and for the light of a wire. */
const EDGE = 10

/** The outline of a subtree: how far it reaches to each side on every level, from its root. */
interface Outline {
  left: number[]
  right: number[]
}

/**
 * A tidy tree: a parent stands in the middle above its children, equal subtrees look equal, and
 * subtrees stand as close together as their outlines allow. Nothing overlaps, whatever the widths.
 */
export function arrangeTree(
  twigs: readonly Twig[],
  /** Levels to keep room for, which can be more than this tree has. */
  levels: number,
  sizes: Sizes,
  room: number,
  gap: number = TIGHT,
): Plan {
  const children = new Map<string, Twig[]>()
  const level = new Map<string, number>()
  const heights: number[] = []
  for (const twig of twigs) {
    const depth = twig.parent === null ? 0 : (level.get(twig.parent) ?? 0) + 1
    level.set(twig.id, depth)
    heights[depth] = Math.max(heights[depth] ?? 0, sizes.node(twig.id).height)
    if (twig.parent !== null)
      children.set(twig.parent, [...(children.get(twig.parent) ?? []), twig])
  }

  /** How far a node stands to the right of its parent. */
  const shift = new Map<string, number>()
  const outlines = new Map<string, Outline>()
  // From the last to the first, so every child has its outline before its parent needs it.
  for (const { id } of twigs.toReversed()) {
    const below = children.get(id) ?? []
    const together: Outline = { left: [], right: [] }
    const at = below.map((child) => {
      const { left, right } = outlines.get(child.id) ?? { left: [], right: [] }
      const x = Math.max(
        ...left.map((edge, depth) => {
          const taken = together.right[depth]
          return taken === undefined ? 0 : taken + gap - edge
        }),
        0,
      )
      left.forEach((edge, depth) => {
        together.left[depth] = Math.min(together.left[depth] ?? Number.POSITIVE_INFINITY, x + edge)
        together.right[depth] = x + (right[depth] ?? 0)
      })
      return x
    })
    const [only] = below
    const middle = only?.side
      ? // As far to the side as it would stand with a neighbour.
        ((sizes.node(only.id).width + gap) / 2) * (only.side === 'left' ? 1 : -1)
      : ((at[0] ?? 0) + (at.at(-1) ?? 0)) / 2
    below.forEach((child, i) => {
      shift.set(child.id, (at[i] ?? 0) - middle)
    })
    const half = sizes.node(id).width / 2
    outlines.set(id, {
      left: [-half, ...together.left.map((x) => x - middle)],
      right: [half, ...together.right.map((x) => x - middle)],
    })
  }

  for (let depth = heights.length; depth < levels; depth++)
    heights.push(Math.max(MISSING, ...heights))
  const outline = outlines.get(twigs[0]?.id ?? '') ?? { left: [0], right: [0] }
  const low = Math.min(...outline.left)
  const wide = Math.max(...outline.right) - low
  const width = Math.max(room, Math.ceil(wide) + 2 * EDGE)

  const tops: number[] = []
  let height = EDGE
  for (const tall of heights) {
    tops.push(height)
    height += tall + DROP
  }

  const nodes = new Map<string, Point>()
  const paths = new Map<string, Point[]>()
  const labels = new Map<string, Point>()
  for (const { id, parent } of twigs) {
    const above = parent === null ? undefined : nodes.get(parent)
    const x = above ? above[0] + (shift.get(id) ?? 0) : (width - wide) / 2 - low
    const depth = level.get(id) ?? 0
    const y = (tops[depth] ?? 0) + (heights[depth] ?? 0) / 2
    nodes.set(id, [x, y])
    if (!above || parent === null) continue
    const from: Point = [above[0], above[1] + sizes.node(parent).height / 2 + 1]
    const to: Point = [x, y - sizes.node(id).height / 2 - 1]
    const path = curveDown(from, to)
    paths.set(id, path)
    // Nearer to the child, where the links of neighbours are furthest apart.
    labels.set(id, path[Math.round(path.length * 0.58)] ?? to)
  }
  return { width, height: height - DROP + EDGE, nodes, paths, labels }
}
