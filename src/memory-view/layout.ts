import { curve, type Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export type Side = 'stack' | 'heap'

export interface MemoryBoxShape {
  key: string
  /** The most rows below its heading in any step, so that what is below it stays where it is. */
  room: number
}

export interface MemoryPointer {
  key: string
  from: { box: string; row: number }
  /** Without a row it leads to the box itself. */
  to: { box: string; row?: number | undefined }
}

export interface MemoryShape {
  /** In their order from top to bottom, with a place also for what is not there now. */
  stack: readonly MemoryBoxShape[]
  heap: readonly MemoryBoxShape[]
  pointers: readonly MemoryPointer[]
  /** The most boxes and rows on the stack in any step, so that the picture keeps its size. */
  deepest: { boxes: number; rows: number }
}

export const headKey = (side: Side) => `head ${side}`

/** Heights that the CSS has too: the heading of a box, a row, and the space below the last row. */
const TITLE = 28
export const ROW = 28
const FOOT = 6
/** Between two boxes above each other. */
const APART = 14
const EDGE = 8
const AWAY = 5
const REACH = { least: 64, most: 210 }
/** How far a wire goes to the side when both of its ends are on the same side. */
const LOOP = 26

const heightOf = (rows: number) => TITLE + rows * ROW + (rows > 0 ? FOOT : 0)
const columnOf = (boxes: number, rows: number) =>
  boxes > 0 ? boxes * (TITLE + FOOT + APART) + rows * ROW - APART : 0

/** The stack on the left and the heap on the right, or below it when there is no room. */
export function arrangeMemory(shape: MemoryShape, sizes: Sizes, room: number): Plan {
  const { stack, heap, pointers, deepest } = shape
  // The headings are as wide as the boxes below them, also when there are none.
  const wide = {
    stack: sizes.node(headKey('stack')).width,
    heap: sizes.node(headKey('heap')).width,
  }
  const tall = {
    stack: columnOf(deepest.boxes, deepest.rows),
    heap: columnOf(
      heap.length,
      heap.reduce((sum, { room }) => sum + room, 0),
    ),
  }
  const head = sizes.node(headKey('stack')).height + 6
  /** A wire between two blocks needs room beside the heap. */
  const inHeap = pointers.some(
    ({ from, to }) =>
      heap.some(({ key }) => key === from.box) && heap.some(({ key }) => key === to.box),
  )
  const spare = room - 2 * EDGE - wide.stack - wide.heap - (inHeap ? LOOP + AWAY : 0)
  const isBeside = spare >= REACH.least
  const reach = Math.min(REACH.most, spare)
  const left = {
    stack: EDGE,
    heap: isBeside ? EDGE + wide.stack + reach : EDGE,
  }
  const top = {
    stack: head,
    heap: isBeside ? head : head + tall.stack + 2 * APART + head,
  }

  const nodes = new Map<string, Point>()
  const boxes = new Map<string, { side: Side; left: number; right: number; top: number }>()
  for (const [side, column] of [
    ['stack', stack],
    ['heap', heap],
  ] as const) {
    const title = sizes.node(headKey(side))
    nodes.set(headKey(side), [left[side] + title.width / 2, top[side] - 6 - title.height / 2])
    let y = top[side]
    for (const { key, room } of column) {
      nodes.set(key, [left[side] + wide[side] / 2, y + TITLE / 2])
      boxes.set(key, { side, left: left[side], right: left[side] + wide[side], top: y })
      y += heightOf(room) + APART
    }
  }

  const paths = new Map<string, readonly Point[]>()
  /** Wires that leave and arrive on the same side. */
  const loops: { key: string; from: Point; to: Point; edge: number }[] = []
  for (const { key, from, to } of pointers) {
    const [a, b] = [boxes.get(from.box), boxes.get(to.box)]
    if (!a || !b) continue
    const rowOf = (box: { top: number }, row: number) => box.top + TITLE + (row + 0.5) * ROW
    const start = rowOf(a, from.row)
    const end = to.row === undefined ? b.top + TITLE / 2 : rowOf(b, to.row)
    if (isBeside && a.side !== b.side) {
      const [near, far] = a.left < b.left ? [a.right, b.left] : [a.left, b.right]
      const away = a.left < b.left ? AWAY : -AWAY
      paths.set(key, curve([near + away, start], [far - away, end]))
    } else {
      // Beside the start of the wire that the same row may have itself.
      const beside = end + Math.sign(start - end) * 5
      // Between the stack and the heap it runs beside all the boxes of both.
      const edge = a.side === b.side ? 0 : EDGE + Math.max(wide.stack, wide.heap)
      loops.push({ key, from: [a.right + AWAY, start], to: [b.right + AWAY, beside], edge })
    }
  }
  // The shortest one is the innermost, so they do not cross.
  const long = ({ from, to }: Pick<(typeof loops)[number], 'from' | 'to'>) =>
    Math.abs(from[1] - to[1])
  loops.sort((a, b) => long(a) - long(b))
  loops.forEach(({ key, from, to, edge }, i) => {
    const out = Math.max(from[0], to[0], edge) + LOOP + (i % 4) * 13
    const turn = Math.sign(to[1] - from[1]) * Math.min(long({ from, to }) / 2, 26)
    paths.set(key, [
      ...bend(from, [out, from[1]], [out, from[1] + turn]),
      ...bend([out, to[1] - turn], [out, to[1]], to),
    ])
  })
  const right = Math.max(
    left.heap + wide.heap,
    left.stack + wide.stack,
    ...[...paths.values()].flatMap((path) => path.map(([x]) => x + 4)),
  )
  const bottom = Math.max(top.stack + tall.stack, top.heap + tall.heap)
  return { width: right + EDGE, height: bottom + EDGE, nodes, paths }
}
