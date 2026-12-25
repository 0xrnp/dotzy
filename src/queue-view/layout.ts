import { curve, type Point } from '../engine/geometry'
import { bend, curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { type Spot, wireKey } from './spots'

export const QUEUE = 'queue'
export const DEAD = 'dead'
/** What stands above the queue and the dead letters. */
export const headKey = (of: typeof QUEUE | typeof DEAD) => `head ${of}`
export const nameKey = (name: string) => `name ${name}`
/** A few words below the name. */
export const noteKey = (name: string) => `note ${name}`
/** The place beside a producer or a worker, for the one item that it has. */
export const slotKey = (name: string) => `slot ${name}`
export const itemKey = (item: string) => `item ${item}`

export interface QueueShape {
  producers: readonly string[]
  workers: readonly string[]
  /** Places that are drawn. */
  places: { queue: number; dead: number }
  items: ReadonlyMap<string, Spot>
  /** Wires for what goes wrong, by worker. */
  back: ReadonlySet<string>
  dead: ReadonlySet<string>
}

/** Space between two items, and between an item and the end of the queue. The CSS has them too. */
const GAP = 6
const PAD = 7
const EDGE = 8
const AWAY = 7
/** Between a slot and the name beside or below it. */
const BESIDE = 8
/** The shortest wire that shows what passes, from left to right and from top to bottom. */
const REACH = 76
const DROP = 58
/** Between two workers above each other, and beside each other. */
const ROW = 26
const COLUMN = 16
/** How far below the queue an item runs that goes back into it, and how far beside it. */
const LANE = 26
const TURN = 38

/** The box around `count` items has its own size, and tells that of one item. */
const inside = (box: number, count: number) => (box - 2 * PAD + GAP) / Math.max(1, count) - GAP

/** Producers, the queue and the workers from left to right, or from top to bottom on a narrow page. */
export function arrangeQueue(shape: QueueShape, sizes: Sizes, room: number): Plan {
  const { producers, workers, places, back, dead } = shape
  const box = { queue: sizes.node(QUEUE), dead: sizes.node(DEAD) }
  const head = { queue: sizes.node(headKey(QUEUE)), dead: sizes.node(headKey(DEAD)) }
  const item = { width: inside(box.queue.width, places.queue), height: box.queue.height - 2 * PAD }
  const half = { width: item.width / 2, height: item.height / 2 }
  /** The name with its note below. */
  const nameOf = (name: string) => {
    const [one, note] = [sizes.node(nameKey(name)), sizes.node(noteKey(name))]
    return { width: Math.max(one.width, note.width), height: one.height + note.height }
  }
  const widest = (names: readonly string[]) =>
    Math.max(0, ...names.map((name) => nameOf(name).width))

  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const slots = new Map<string, Point>()
  const sideOf = (names: readonly string[]) =>
    names.length > 0 ? widest(names) + BESIDE + item.width + AWAY : 0
  const [left, right] = [sideOf(producers), sideOf(workers)]
  const gaps = (producers.length > 0 ? 1 : 0) + (workers.length > 0 ? 1 : 0)
  const turn = producers.length === 0 && back.size > 0 ? TURN : 0
  const spare = room - 2 * EDGE - turn - left - right - box.queue.width - gaps * AWAY
  const isWide = spare >= gaps * REACH

  let [width, height] = [room, 0]
  let queue: Point
  let grave: Point = [0, 0]
  if (isWide) {
    const reach = gaps > 0 ? Math.min(2.4 * REACH, spare / gaps) : 0
    width = 2 * EDGE + left + right + turn + box.queue.width + gaps * (AWAY + reach)
    const row = Math.max(
      item.height,
      ...[...producers, ...workers].map((name) => nameOf(name).height),
    )
    const most = Math.max(producers.length, workers.length, 1)
    const around =
      box.queue.height + 2 * Math.max(head.queue.height + 6, back.size > 0 ? LANE + 12 : 0)
    const tall = Math.max(most * (row + ROW) - ROW + 2 * EDGE, around)
    const middle = tall / 2
    const start = EDGE + left + turn + (producers.length > 0 ? reach + AWAY : 0)
    const end = start + box.queue.width
    queue = [(start + end) / 2, middle]
    height = tall
    /** The name beside its slot, from the edge at `x` to the side that `sign` says. */
    const write = (name: string, x: number, y: number, sign: 1 | -1) => {
      const [one, note] = [sizes.node(nameKey(name)), sizes.node(noteKey(name))]
      nodes.set(nameKey(name), [x + (sign * one.width) / 2, y])
      nodes.set(noteKey(name), [x + (sign * note.width) / 2, y + (one.height + note.height) / 2])
    }
    const column = (names: readonly string[], place: (name: string, y: number) => void) => {
      names.forEach((name, i) => {
        place(name, middle + (i - (names.length - 1) / 2) * (row + ROW))
      })
    }
    column(producers, (name, y) => {
      const x = EDGE + left - AWAY - half.width
      slots.set(name, [x, y])
      write(name, x - half.width - BESIDE, y, -1)
      paths.set(wireKey('in', name), curve([x + half.width + AWAY, y], [start - AWAY, middle]))
    })
    const desk = end + AWAY + reach + AWAY
    const lane = middle + box.queue.height / 2 + LANE - 8
    const down = desk - AWAY - 18
    column(workers, (name, y) => {
      const x = desk + half.width
      slots.set(name, [x, y])
      write(name, x + half.width + BESIDE, y, 1)
      paths.set(wireKey('out', name), curve([end + AWAY, middle], [desk - AWAY, y]))
      const from: Point = [desk - AWAY, y + half.height - 6]
      paths.set(wireKey('back', name), [
        ...curve(from, [end - 10, lane]),
        ...bend(
          [start + 6, lane],
          [start - TURN + 4, lane],
          [start - AWAY - 2, middle + half.height],
        ),
      ])
      paths.set(wireKey('dead', name), bend(from, [down, from[1]], [down, tall + 20]))
    })
    if (dead.size > 0) {
      const x = Math.min(width - EDGE - box.dead.width / 2, Math.max(down + 14, 0))
      grave = [Math.max(x, EDGE + box.dead.width / 2), tall + 20 + AWAY + box.dead.height / 2]
      height = grave[1] + box.dead.height / 2 + EDGE
    }
  } else {
    /** Places names in a row, and gives their middles. */
    const across = (names: readonly string[]) => {
      const cells = names.map((name) => Math.max(item.width, nameOf(name).width))
      const used = cells.reduce((sum, cell) => sum + cell, 0) + COLUMN * (names.length - 1)
      let x = Math.max(EDGE, (width - used) / 2)
      return names.map((name, i): [string, number] => {
        const cell = cells[i] ?? 0
        x += cell + COLUMN
        return [name, x - COLUMN - cell / 2]
      })
    }
    const span = (names: readonly string[]) =>
      names.reduce((sum, name) => sum + Math.max(item.width, nameOf(name).width) + COLUMN, -COLUMN)
    const lane = back.size > 0 ? 34 : 0
    width = Math.max(
      room,
      box.queue.width + 2 * EDGE + lane,
      span(producers) + 2 * EDGE,
      span(workers) + 2 * EDGE,
      dead.size > 0 ? box.dead.width + 2 * EDGE : 0,
    )
    /** The name in the middle, from `top` down. */
    const write = (name: string, x: number, top: number) => {
      const [one, note] = [sizes.node(nameKey(name)), sizes.node(noteKey(name))]
      nodes.set(nameKey(name), [x, top + one.height / 2])
      nodes.set(noteKey(name), [x, top + one.height + note.height / 2])
    }
    const tallest = (names: readonly string[]) =>
      Math.max(0, ...names.map((name) => nameOf(name).height))
    const top = producers.length > 0 ? tallest(producers) + BESIDE + item.height + AWAY : 0
    const middle = top + (top > 0 ? DROP + AWAY : 0) + head.queue.height + 6 + box.queue.height / 2
    queue = [(width + lane) / 2, middle]
    const [start, end] = [queue[0] - box.queue.width / 2, queue[0] + box.queue.width / 2]
    const under = middle + box.queue.height / 2 + AWAY
    for (const [name, x] of across(producers)) {
      const y = top - AWAY - half.height
      slots.set(name, [x, y])
      write(name, x, y - half.height - BESIDE - nameOf(name).height)
      paths.set(
        wireKey('in', name),
        curveDown([x, top], [start + 4, under - box.queue.height - 2 * AWAY]),
      )
    }
    const desk = under + DROP
    height = under
    for (const [name, x] of across(workers)) {
      const y = desk + AWAY + half.height
      const { height: tall } = nameOf(name)
      slots.set(name, [x, y])
      write(name, x, y + half.height + BESIDE)
      height = Math.max(height, y + half.height + BESIDE + tall)
      paths.set(wireKey('out', name), curveDown([end - 4, under], [x, desk]))
      paths.set(wireKey('back', name), [
        ...curveDown([x - half.width + 6, desk], [start - lane + 8, under]),
        ...bend(
          [start - lane + 8, middle + 10],
          [start - lane + 8, middle],
          [start - AWAY, middle],
        ),
      ])
    }
    if (dead.size > 0) {
      const from = height + AWAY
      const until = from + DROP * 0.8
      grave = [width / 2, until + AWAY + head.dead.height + 6 + box.dead.height / 2]
      for (const [name, x] of across(workers))
        paths.set(wireKey('dead', name), curveDown([x, from], [grave[0], until]))
      height = grave[1] + box.dead.height / 2
    }
    height += EDGE
  }

  nodes.set(QUEUE, queue)
  // From top to bottom the items come in from above, on the left.
  nodes.set(headKey(QUEUE), [
    queue[0] + ((box.queue.width - head.queue.width) / 2) * (isWide ? -1 : 1),
    queue[1] - (box.queue.height + head.queue.height) / 2 - 6,
  ])
  if (dead.size > 0) {
    nodes.set(DEAD, grave)
    nodes.set(
      headKey(DEAD),
      isWide
        ? [grave[0] + (box.dead.width + head.dead.width) / 2 + BESIDE, grave[1]]
        : [grave[0], grave[1] - (box.dead.height + head.dead.height) / 2 - 6],
    )
  }
  for (const [name, point] of slots) nodes.set(slotKey(name), point)
  for (const [key, spot] of shape.items) {
    const along = ([x, y]: Point, box: number, at: number): Point => [
      x - box / 2 + PAD + half.width + at * (item.width + GAP),
      y,
    ]
    let point: Point | undefined
    if (spot.in === 'hands') point = slots.get(spot.of)
    // The front of the queue is on the side of the workers.
    else if (spot.in === 'queue') point = along(queue, box.queue.width, places.queue - 1 - spot.at)
    else point = along(grave, box.dead.width, spot.at)
    if (point) nodes.set(itemKey(key), point)
  }
  return { width, height, nodes, paths }
}
