import { curve, largest, type Point } from '../engine/geometry'
import { bend, type Size } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { type Cell, inKey, outKey, titleKey, wireKey } from './cells'

const EDGE = 8
/** Between a wire and what it leads to. */
const AWAY = 3
/** Between two tracks above each other. */
const LANE = 10
const FRAME = { above: 8, below: 11 }
/** Between two lines of a long row. */
const BETWEEN = 24

/** Room for wires, from left to right. */
interface Room {
  /** The wire between two boxes. */
  gap: number
  /** Beside alternatives, where tracks part and meet. */
  fork: number
  /** Beside what repeats, where tracks go up or down. */
  side: number
  /** Beside what stands in a frame. */
  frame: number
  /** At both ends of a long row, which goes on below. */
  left: number
  right: number
}
const LOOSE: Room = { gap: 24, fork: 38, side: 24, frame: 14, left: 26, right: 16 }
/** For a phone, where the words need the room. */
const TIGHT: Room = { gap: 17, fork: 25, side: 17, frame: 8, left: 21, right: 10 }
const NARROW = 480
/** What an end of the whole track adds to its line. */
const DOT = 14
const ROUND = 7

/** A part of the drawing with its size. Heights count from the track that comes in. */
interface Block {
  width: number
  above: number
  below: number
  /** Where the track enters and leaves, from the left. */
  enter: number
  leave: number
  /** How much lower the track leaves. */
  drop: number
  /** Puts it down, with its left side at `x` and its track at `y`. */
  put: (x: number, y: number) => void
}

/** A line around corners. */
function round(points: readonly Point[]): Point[] {
  return points.flatMap((corner, i): Point[] => {
    const [before, after] = [points[i - 1], points[i + 1]]
    if (!before || !after) return [corner]
    const towards = (to: Point): Point => {
      const far = Math.hypot(to[0] - corner[0], to[1] - corner[1]) || 1
      const by = Math.min(ROUND, far / 2) / far
      return [corner[0] + (to[0] - corner[0]) * by, corner[1] + (to[1] - corner[1]) * by]
    }
    return bend(towards(before), corner, towards(after), 5)
  })
}

export interface RegexPlan extends Plan {
  /** How large each frame has to be. */
  frames: ReadonlyMap<string, Size>
}

/**
 * Boxes from left to right. A row that is wider than the room goes on in the next line, also inside
 * of a group, so only a single thing that is too wide makes the drawing scroll.
 */
export function arrangeRegex(cell: Cell, sizes: Sizes, room: number): RegexPlan {
  const { gap, fork, side, frame: beside, left: turn, right: end } = room < NARROW ? TIGHT : LOOSE
  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const labels = new Map<string, Point>()
  const frames = new Map<string, Size>()

  const leaf = (id: string): Block => {
    const { width, height } = sizes.node(id)
    return {
      width,
      above: height / 2,
      below: height / 2,
      enter: 0,
      leave: width,
      drop: 0,
      put: (x, y) => nodes.set(id, [x + width / 2, y]),
    }
  }

  const line = (id: string, blocks: readonly Block[], start: number): Block => {
    const spots: Point[] = []
    let [x, y, above, below] = [0, 0, 0, 0]
    for (const block of blocks) {
      spots.push([x, y])
      above = Math.max(above, block.above - y)
      below = Math.max(below, block.below + y)
      x += block.width + gap
      y += block.drop
    }
    const last = blocks.length - 1
    return {
      width: x - gap,
      above,
      below,
      enter: blocks[0]?.enter ?? 0,
      leave: (spots[last]?.[0] ?? 0) + (blocks[last]?.leave ?? 0),
      drop: y,
      put: (left, top) => {
        blocks.forEach((block, i) => {
          const [dx, dy] = spots[i] ?? [0, 0]
          block.put(left + dx, top + dy)
          const [before, spot] = [blocks[i - 1], spots[i - 1]]
          if (!before || !spot) return
          paths.set(wireKey(id, start + i), [
            [left + spot[0] + before.leave + AWAY, top + dy],
            [left + dx + block.enter - AWAY, top + dy],
          ])
        })
      },
    }
  }

  const lines = (
    { id, cells }: Extract<Cell, { kind: 'row' }>,
    blocks: readonly Block[],
    most: number,
  ): Block => {
    const groups: Block[][] = [[]]
    let used = 0
    // The two ends of the whole track never stand alone in a line.
    const sticks = (i: number) => cells[i]?.kind === 'dot' || (i === 1 && cells[0]?.kind === 'dot')
    for (const [i, block] of blocks.entries()) {
      const here = groups.at(-1)
      if (here && here.length > 0 && used + block.width > most && !sticks(i)) {
        groups.push([block])
        used = 0
      } else here?.push(block)
      used += block.width + gap
    }
    let start = 0
    let y = 0
    const rows = groups.map((group, i) => {
      const row = line(id, group, start)
      if (i > 0) y += BETWEEN + row.above
      const placed = { row, start, x: i === 0 ? 0 : turn, y }
      start += group.length
      y += row.below
      return placed
    })
    const last = rows.at(-1)
    return {
      width: Math.max(...rows.map(({ row, x }) => x + row.width)) + (rows.length > 1 ? end : 0),
      above: rows[0]?.row.above ?? 0,
      below: y,
      enter: rows[0]?.row.enter ?? 0,
      leave: (last?.x ?? 0) + (last?.row.leave ?? 0),
      drop: (last?.y ?? 0) + (last?.row.drop ?? 0),
      put: (left, top) => {
        rows.forEach(({ row, start, x, y }, i) => {
          row.put(left + x, top + y)
          const before = rows[i - 1]
          if (!before) return
          const from: Point = [
            left + before.x + before.row.leave + AWAY,
            top + before.y + before.row.drop,
          ]
          const right = left + before.x + before.row.width + end - 4
          const between = top + y - row.above - BETWEEN / 2
          paths.set(
            wireKey(id, start),
            round([
              from,
              [right, from[1]],
              [right, between],
              [left + 5, between],
              [left + 5, top + y],
              [left + x + row.enter - AWAY, top + y],
            ]),
          )
        })
      },
    }
  }

  const ways = (id: string, blocks: readonly Block[]): Block => {
    const [first] = blocks
    const wide = largest(blocks.map(({ width }) => width))
    const dot = sizes.node(inKey(id)).width
    const width = wide + 2 * fork
    let y = 0
    const spots = blocks.map((block, i) => {
      if (i > 0) y += LANE + block.above
      const spot = y
      y += block.below
      return spot
    })
    const drop = first?.drop ?? 0
    return {
      width,
      above: first?.above ?? 0,
      below: y,
      enter: 0,
      leave: width,
      drop,
      put: (left, top) => {
        nodes.set(inKey(id), [left + dot / 2, top])
        nodes.set(outKey(id), [left + width - dot / 2, top + drop])
        blocks.forEach((block, i) => {
          const at = top + (spots[i] ?? 0)
          block.put(left + fork, at)
          paths.set(wireKey(id, `in ${i}`), [
            ...curve([left + dot + AWAY, top], [left + fork - AWAY, at]),
            [left + fork + block.enter - AWAY, at],
          ])
          paths.set(wireKey(id, `out ${i}`), [
            [left + fork + block.leave + AWAY, at + block.drop],
            ...curve(
              [left + fork + wide + AWAY, at + block.drop],
              [left + width - dot - AWAY, top + drop],
            ),
          ])
        })
      },
    }
  }

  const frame = (id: string, block: Block): Block => {
    const title = sizes.node(titleKey(id))
    const width = Math.max(block.width + 2 * beside, title.width + 20)
    const inside = (width - block.width) / 2
    const top = block.above + FRAME.above + title.height / 2
    const below = block.below + FRAME.below
    return {
      width,
      above: top + title.height / 2,
      below,
      enter: inside + block.enter,
      leave: inside + block.leave,
      drop: block.drop,
      put: (left, y) => {
        frames.set(id, { width, height: top + below })
        nodes.set(id, [left + width / 2, y + (below - top) / 2])
        nodes.set(titleKey(id), [left + 9 + title.width / 2, y - top])
        block.put(left + inside, y)
      },
    }
  }

  const loop = ({ id, back, skip }: Extract<Cell, { kind: 'loop' }>, block: Block): Block => {
    const dot = sizes.node(inKey(id)).width
    const label = sizes.label(wireKey(id, back ? 'back' : 'skip'))
    // The track can be seen on both sides of its label.
    const width = Math.max(block.width + 2 * side, label.width + 2 * side + 16)
    const inside = (width - block.width) / 2
    const over = block.above + LANE + label.height / 2
    const under = block.below + LANE + (back ? 0 : label.height / 2)
    return {
      width,
      above: back ? over + label.height / 2 : block.above,
      below: skip ? under + (back ? 2 : label.height / 2) : block.below,
      enter: 0,
      leave: width,
      drop: block.drop,
      put: (left, top) => {
        const [first, last] = [left + dot / 2, left + width - dot / 2]
        const low = top + block.drop
        nodes.set(inKey(id), [first, top])
        nodes.set(outKey(id), [last, low])
        block.put(left + inside, top)
        paths.set(wireKey(id, 'in 0'), [
          [left + dot + AWAY, top],
          [left + inside + block.enter - AWAY, top],
        ])
        paths.set(wireKey(id, 'out 0'), [
          [left + inside + block.leave + AWAY, low],
          [left + width - dot - AWAY, low],
        ])
        const far = dot / 2 + AWAY
        const around = (name: 'back' | 'skip', points: readonly Point[], y: number) => {
          paths.set(wireKey(id, name), round(points))
          if (back === (name === 'back')) labels.set(wireKey(id, name), [(first + last) / 2, y])
        }
        const [above, below] = [top - over, top + under]
        if (back)
          around(
            'back',
            [
              [last, low - far],
              [last, above],
              [first, above],
              [first, top - far],
            ],
            above,
          )
        if (skip)
          around(
            'skip',
            [
              [first, top + far],
              [first, below],
              [last, below],
              [last, low + far],
            ],
            below,
          )
      },
    }
  }

  /** Every cell in one line, as wide as it wants to be. */
  const free = new Map<Cell, Block>()
  const build = (cell: Cell, most: number): Block => {
    const whole = free.get(cell)
    // Asking for what fits as it is again would take twice as long for every group inside a group.
    if (whole && (whole.width <= most || cell.kind === 'box' || cell.kind === 'dot')) return whole
    switch (cell.kind) {
      case 'box':
      case 'dot':
        return leaf(cell.id)
      case 'row': {
        const isFree = most === Number.POSITIVE_INFINITY
        const dots = cell.cells[0]?.kind === 'dot' ? DOT : 0
        const inside = isFree ? most : most - turn - end - dots
        const blocks = cell.cells.map((one) => build(one, inside))
        return isFree ? line(cell.id, blocks, 0) : lines(cell, blocks, inside)
      }
      case 'ways':
        return ways(
          cell.id,
          cell.cells.map((one) => build(one, most - 2 * fork)),
        )
      case 'frame':
        return frame(cell.id, build(cell.cell, most - 2 * beside))
      case 'loop':
        return loop(cell, build(cell.cell, most - 2 * side))
    }
  }
  const measure = (cell: Cell): void => {
    if (cell.kind === 'row' || cell.kind === 'ways') cell.cells.forEach(measure)
    else if (cell.kind === 'frame' || cell.kind === 'loop') measure(cell.cell)
    free.set(cell, build(cell, Number.POSITIVE_INFINITY))
  }
  measure(cell)
  const all = build(cell, room - 2 * EDGE)
  all.put(EDGE, EDGE + all.above)
  return {
    width: Math.max(room, all.width + 2 * EDGE),
    height: all.above + all.below + 2 * EDGE,
    nodes,
    paths,
    labels,
    frames,
  }
}
