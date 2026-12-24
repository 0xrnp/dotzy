import type { Point } from '../engine/geometry'
import { bend, beside, leave } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export interface Item {
  id: string
  /** The node that each link goes to. `null` is a link to nothing, undefined is no link. */
  next: string | null | undefined
  prev: string | null | undefined
  aside: boolean
}

export interface Row {
  items: readonly Item[]
  /** Names, and the node each one points at. */
  pointers: readonly (readonly [name: string, id: string | null])[]
}

export type Way = 'next' | 'prev'

export const wireKey = (id: string, way: Way) => `${way} ${id}`
export const nullKey = (id: string, way: Way) => `null ${way} ${id}`
export const pointerKey = (name: string) => `pointer ${name}`

const EDGE = 12
/** Space between two nodes. */
const GAP = 60
const WIDE_GAP = 130
/** Between a node and the word null beside or above it. */
const STUB = 46
/** From the row down to a node that is not in it. */
const DROP = 104
/** Between the two wires of neighbours that point at each other. */
const APART = 8
const AWAY = 4
const TAG = 22

/** Where the word null goes for a link to nothing. */
function sideOf({ items }: Row, item: Item, way: Way): 'left' | 'right' | 'above' {
  const row = items.filter(({ aside }) => !aside)
  if (item.aside) return 'right'
  const [first, last] = [row[0], row.at(-1)]
  if (way === 'next') return item === last ? 'right' : item === first ? 'left' : 'above'
  return item === first ? 'left' : item === last ? 'right' : 'above'
}

/** How many nodes a link jumps over. */
function jumped({ items }: Row, from: string, to: string): number {
  const row = items.filter(({ aside }) => !aside).map(({ id }) => id)
  const [a, b] = [row.indexOf(from), row.indexOf(to)]
  return a < 0 || b < 0 ? 0 : Math.abs(a - b) - 1
}

const linksOf = ({ items }: Row) =>
  items.flatMap((item) =>
    (['next', 'prev'] as const).flatMap((way) => {
      const to = item[way]
      return to === undefined ? [] : [{ item, way, to }]
    }),
  )
const rise = (over: number) => 24 + 14 * over

/** Room that one row needs beside, above and below its nodes. */
function needs(row: Row) {
  const links = linksOf(row)
  const nulls = links.flatMap(({ item, way, to }) => (to === null ? [sideOf(row, item, way)] : []))
  const piles = new Map<string, number>()
  for (const [, id] of row.pointers) if (id !== null) piles.set(id, (piles.get(id) ?? 0) + 1)
  return {
    left: nulls.includes('left'),
    right: nulls.includes('right'),
    above: Math.max(
      nulls.includes('above') ? STUB + 14 : 0,
      ...links.map(({ item, to }) => {
        const over = to === null ? 0 : jumped(row, item.id, to)
        return over > 0 ? rise(over) + 4 : 0
      }),
    ),
    pile: Math.max(0, ...piles.values()),
    aside: row.items.some(({ aside }) => aside),
    count: row.items.filter(({ aside }) => !aside).length,
    nothing: row.pointers.some(([, id]) => id === null),
  }
}

/** A row of nodes. `all` holds every frame, so that they all get the same amount of room. */
export function arrangeList(row: Row, all: readonly Row[], sizes: Sizes, room: number): Plan {
  const wants = all.map(needs)
  const some = (test: (want: ReturnType<typeof needs>) => boolean) => wants.some(test)
  const most = (read: (want: ReturnType<typeof needs>) => number) => Math.max(0, ...wants.map(read))
  const items = row.items.filter(({ aside }) => !aside)

  const word = Math.max(
    0,
    ...linksOf(row).map(({ item, way }) => sizes.node(nullKey(item.id, way)).width),
  )
  const stub = STUB + Math.max(36, word)
  const [left, right] = [some((want) => want.left), some((want) => want.right)]
  const margins = 2 * EDGE + (left ? stub : 0) + (right ? stub : 0)
  const wide = Math.max(0, ...row.items.map(({ id }) => sizes.node(id).width))
  const count = Math.max(
    1,
    most((want) => want.count),
  )
  const space = (room - margins - wide * count) / Math.max(1, count - 1)
  const pitch = wide + Math.min(WIDE_GAP, Math.max(GAP, space))
  const tall = Math.max(0, ...row.items.map(({ id }) => sizes.node(id).height))

  const start = EDGE + (left ? stub : 0) + wide / 2
  const y = EDGE + most((want) => want.above) + tall / 2
  const nodes = new Map<string, Point>()
  items.forEach(({ id }, i) => {
    nodes.set(id, [start + i * pitch, y])
  })
  // A node outside the row stands below the gap it belongs to.
  row.items.forEach(({ id, aside }, i) => {
    if (!aside) return
    const before = row.items.slice(0, i).filter((item) => !item.aside).length
    nodes.set(id, [start + (before - 0.5) * pitch, y + DROP])
  })

  const links = linksOf(row)
  const paths = new Map<string, readonly Point[]>()
  for (const { item, way, to } of links) {
    const from = nodes.get(item.id)
    const box = sizes.node(item.id)
    const key = wireKey(item.id, way)
    if (!from) continue
    if (to === null) {
      const side = sideOf(row, item, way)
      const name = sizes.node(nullKey(item.id, way))
      const sign = side === 'left' ? -1 : 1
      const end: Point =
        side === 'above'
          ? [from[0], from[1] - box.height / 2 - STUB]
          : [from[0] + sign * (box.width / 2 + STUB), from[1]]
      const at: Point =
        side === 'above' ? [end[0], end[1] - 9] : [end[0] + (sign * name.width) / 2, end[1]]
      nodes.set(nullKey(item.id, way), at)
      paths.set(key, [leave(from, box, end, AWAY), end])
      continue
    }
    const target = nodes.get(to)
    if (!target) continue
    const over = jumped(row, item.id, to)
    if (over > 0) {
      const sign = Math.sign(target[0] - from[0])
      const top = (point: Point, size: number, shift: number): Point => [
        point[0] + shift,
        point[1] - size / 2 - AWAY,
      ]
      const a = top(from, box.height, sign * 7)
      const b = top(target, sizes.node(to).height, -sign * 7)
      paths.set(key, bend(a, [(a[0] + b[0]) / 2, a[1] - 2 * rise(over)], b))
      continue
    }
    const answered = links.some((other) => other.item.id === to && other.to === item.id)
    const a = leave(from, box, target, AWAY)
    const b = leave(target, sizes.node(to), from, AWAY)
    paths.set(key, answered ? beside(a, b, APART) : [a, b])
  }

  const under = y + tall / 2 + 6
  const piles = new Map<string, number>()
  let nothing = EDGE
  const floor = under + most((want) => want.pile) * TAG
  const deep = some((want) => want.aside) ? Math.max(floor, y + DROP + tall / 2 + 6) : floor
  for (const [name, id] of row.pointers) {
    const key = pointerKey(name)
    const { width } = sizes.node(key)
    const at = id === null ? undefined : nodes.get(id)
    if (at && id !== null) {
      const pile = piles.get(id) ?? 0
      piles.set(id, pile + 1)
      nodes.set(key, [at[0], at[1] + tall / 2 + 6 + (pile + 0.5) * TAG])
    } else {
      nodes.set(key, [nothing + width / 2, deep + TAG / 2])
      nothing += width + 18
    }
  }
  return {
    width: Math.max(room, margins + count * wide + (count - 1) * (pitch - wide)),
    height: deep + (some((want) => want.nothing) ? TAG : 0) + EDGE / 2,
    nodes,
    paths,
  }
}
