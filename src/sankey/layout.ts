import type { Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { amountOf, field, signalAt, textAt } from '../plot/read'
import { arrange, linkKey, type Slot } from '../wire-graph/layout'
import { type Segment, untangle } from './untangle'

export interface SankeyNode {
  id: string
  /** The id when left out. */
  label?: string | undefined
  /** Colour of what goes out of it: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface SankeyLink {
  /** The id of a node. One that is not among the `nodes` is drawn with its id as the name. */
  from: string
  to: string
  /** How much flows. What is nothing or missing is not drawn. */
  value: number | null | undefined
  /** `live` moves, and `failed`, `down` and `strained` have the colours of that. */
  signal?: Signal | undefined
  /** Its own colour. That of the node it comes from when left out. */
  color?: Tone | undefined
}

export interface NodeModel {
  id: string
  label: string
  column: number
  /** What comes in from others, and what goes out to them. */
  in: number
  out: number
  /** What flows into itself. It is told, and not drawn. */
  self: number
  top: number
  height: number
}

export interface FlowModel {
  key: string
  from: string
  to: string
  value: number
  signal: Signal | undefined
  color: Tone | undefined
  /** Runs from right to left, because it closes a circle. */
  back: boolean
  thick: number
  /** Its middle at every column that it touches, from left to right. */
  stops: readonly { column: number; y: number }[]
}

export interface SankeyModel {
  columns: number
  nodes: readonly NodeModel[]
  flows: readonly FlowModel[]
  /** How many small flows are left out of the drawing. */
  hidden: number
  height: number
  /** There is room for a name above every node. */
  named: boolean
}

/** More flows than this are a smear, and slow. The smallest are only in the table then. */
const MOST = 300
/** Height of a name above its node. */
export const NAME = 24
/** Space between two nodes in a column without room for names. */
const TIGHT = 7
/** Space beside a flow that passes a column. */
const PASS = 10
const ROUNDS = 12

export interface CleanLink extends Omit<SankeyLink, 'value'> {
  value: number
}

/** Only the known fields, because a page may have others that nobody can write or compare. */
export function readNodes(nodes: readonly SankeyNode[]): SankeyNode[] {
  return nodes.flatMap((node): SankeyNode[] => {
    const id = textAt(node, 'id')
    return id === undefined
      ? []
      : [{ id, label: textAt(node, 'label'), color: textAt(node, 'color') }]
  })
}

/** Adds up what runs between the same two nodes, and leaves out what is nothing. */
export function readLinks(links: readonly SankeyLink[]): CleanLink[] {
  const known = new Map<string, CleanLink>()
  for (const link of links) {
    const value = amountOf(field(link, 'value'))
    const [from, to] = [textAt(link, 'from'), textAt(link, 'to')]
    if (!value || from === undefined || to === undefined) continue
    const key = linkKey({ from, to })
    const same = known.get(key)
    if (same) same.value += value
    else known.set(key, { from, to, value, signal: signalAt(link), color: textAt(link, 'color') })
  }
  return [...known.values()]
}

interface Place {
  slot: Slot
  height: number
  y: number
}

/** Pushes the places of a column apart, first down and then up, without changing their order. */
function settle(column: Place[], gapOf: (place: Place) => number, height: number): void {
  let edge = 0
  for (const place of column) {
    place.y = Math.max(place.y, edge + gapOf(place))
    edge = place.y + place.height
  }
  edge = height
  for (const place of column.toReversed()) {
    place.y = Math.min(place.y, edge - place.height)
    edge = place.y - gapOf(place)
  }
}

export function readSankey(
  nodes: readonly SankeyNode[],
  links: readonly CleanLink[],
  wanted: number | undefined,
): SankeyModel {
  const others = links.filter(({ from, to }) => from !== to)
  const all = others.toSorted((a, b) => b.value - a.value)
  const drawn = new Set(all.slice(0, MOST))
  // In the order of the page, which is the order of nodes that nothing else decides.
  const between = others.filter((link) => drawn.has(link))
  const known = new Map(nodes.map((node) => [node.id, node]))
  const itself = links.filter(({ from, to }) => from === to)
  const used = new Set([...between, ...itself].flatMap(({ from, to }) => [from, to]))
  const ids = new Set([...known.keys(), ...used])
  const { columns: start, routes } = arrange(
    [...ids].filter((id) => used.has(id)),
    between.map(({ from, to }) => ({ from, to })),
  )
  const linkOf = new Map(between.map((link) => [linkKey(link), link]))

  const segments = routes.flatMap(({ key, slots }) => {
    // In shares of the largest, or two huge ones that cross cost more than any number can say.
    const value = (linkOf.get(key)?.value ?? 0) / (all[0]?.value ?? 1)
    return slots.slice(1).map((slot, i): Segment => {
      const before = slots[i] ?? slot
      return before.column < slot.column
        ? { left: before, right: slot, value }
        : { left: slot, right: before, value }
    })
  })
  const columns = untangle(start, segments)

  const sides = new Map<Slot, { left: number; right: number }>()
  for (const column of columns) for (const slot of column) sides.set(slot, { left: 0, right: 0 })
  const neighbours = new Map<Slot, { slot: Slot; value: number }[]>()
  const join = (a: Slot, b: Slot, value: number) => {
    const list = neighbours.get(a) ?? []
    list.push({ slot: b, value })
    neighbours.set(a, list)
  }
  for (const { key, slots } of routes) {
    const value = linkOf.get(key)?.value ?? 0
    slots.forEach((slot, i) => {
      const next = slots[i + 1]
      if (!next) return
      const [a, b] = slot.column < next.column ? [slot, next] : [next, slot]
      const [left, right] = [sides.get(a), sides.get(b)]
      if (left) left.right += value
      if (right) right.left += value
      join(a, b, value)
      join(b, a, value)
    })
  }
  const amount = (slot: Slot) => {
    const { left = 0, right = 0 } = sides.get(slot) ?? {}
    return Math.max(left, right)
  }

  const most = columns.reduce((n, list) => Math.max(n, list.filter(({ node }) => node).length), 1)
  const height = Math.max(80, wanted ?? Math.min(1200, Math.max(300, most * (NAME + 34))))
  const named = most * (NAME + 8) <= height
  const nodeGap = named ? NAME : Math.min(TIGHT, (height * 0.5) / most)
  // Where many flows pass a column, they come closer to each other.
  const passGaps = columns.map((column) => {
    const passing = column.filter(({ node }) => node === null).length
    const left = height * 0.8 - (column.length - passing) * nodeGap
    return passing > 0 ? Math.min(PASS, Math.max(0, left / passing)) : 0
  })
  const gapOf = ({ node, column }: Slot) => (node === null ? (passGaps[column] ?? 0) : nodeGap)
  // The fullest column decides how thick one unit is.
  const scale = columns.reduce((least, column) => {
    const sum = column.reduce((total, slot) => total + amount(slot), 0)
    const gaps = column.reduce((total, slot) => total + gapOf(slot), 0)
    return sum > 0 ? Math.min(least, (height - gaps) / sum) : least
  }, Number.POSITIVE_INFINITY)
  const unit = Number.isFinite(scale) ? scale : 0

  const placeOf = new Map<Slot, Place>()
  const places = columns.map((column) => {
    let y = 0
    return column.map((slot): Place => {
      const place = { slot, height: amount(slot) * unit, y: y + gapOf(slot) }
      y = place.y + place.height
      placeOf.set(slot, place)
      return place
    })
  })
  const middle = (slot: Slot) => {
    const { y = 0, height: tall = 0 } = placeOf.get(slot) ?? {}
    return y + tall / 2
  }
  // Every place goes to the middle of what it is connected with, more and more gently.
  for (let round = 0; round < ROUNDS; round++) {
    const back = round % 2 === 1
    const pull = 0.98 ** round
    for (const column of back ? places.toReversed() : places) {
      for (const place of column) {
        const near = (neighbours.get(place.slot) ?? []).filter(({ slot }) =>
          back ? slot.column > place.slot.column : slot.column < place.slot.column,
        )
        const sum = near.reduce((total, { value }) => total + value, 0)
        if (sum === 0) continue
        const want = near.reduce(
          (total, { slot, value }) => total + middle(slot) * (value / sum),
          0,
        )
        place.y += (want - place.height / 2 - place.y) * pull
      }
      settle(column, ({ slot }) => gapOf(slot), height)
    }
  }

  // Flows leave a side in the order in which they arrive on the other, so they do not cross there.
  const ports = new Map<string, number>()
  const portOf = (key: string, slot: Slot, side: 'left' | 'right') =>
    `${key}\n${slot.column}\n${side}`
  for (const side of ['left', 'right'] as const) {
    const lists = new Map<Slot, { key: string; other: number; value: number }[]>()
    for (const { key, slots } of routes) {
      const value = linkOf.get(key)?.value ?? 0
      slots.forEach((slot, i) => {
        for (const other of [slots[i - 1], slots[i + 1]]) {
          if (!other || other.column < slot.column !== (side === 'left')) continue
          const list = lists.get(slot) ?? []
          list.push({ key, other: middle(other), value })
          lists.set(slot, list)
        }
      })
    }
    for (const [slot, list] of lists) {
      const total = list.reduce((sum, { value }) => sum + value, 0) * unit
      let y = middle(slot) - total / 2
      for (const { key, value } of list.sort((a, b) => a.other - b.other)) {
        ports.set(portOf(key, slot, side), y + (value * unit) / 2)
        y += value * unit
      }
    }
  }

  const sums = new Map<string, { in: number; out: number; self: number }>()
  const sumOf = (id: string) => {
    const sum = sums.get(id) ?? { in: 0, out: 0, self: 0 }
    sums.set(id, sum)
    return sum
  }
  for (const { from, value } of itself) sumOf(from).self += value
  for (const { from, to, value } of others) {
    sumOf(from).out += value
    sumOf(to).in += value
  }

  return {
    columns: columns.length,
    height,
    named,
    hidden: others.length - between.length,
    nodes: places.flatMap((column) =>
      column.flatMap(({ slot, y, height: tall }): NodeModel[] => {
        if (slot.node === null) return []
        const { label } = known.get(slot.node) ?? {}
        const id = slot.node
        return [{ id, label: label ?? id, column: slot.column, ...sumOf(id), top: y, height: tall }]
      }),
    ),
    flows: routes.flatMap(({ key, from, to, slots }): FlowModel[] => {
      const link = linkOf.get(key)
      if (!link) return []
      const back = (slots[0]?.column ?? 0) > (slots.at(-1)?.column ?? 0)
      const stops = (back ? slots.toReversed() : [...slots]).map((slot, i) => ({
        column: slot.column,
        y: ports.get(portOf(key, slot, i === 0 ? 'right' : 'left')) ?? middle(slot),
      }))
      return [
        {
          key,
          from,
          to,
          value: link.value,
          signal: link.signal,
          color: link.color ?? known.get(from)?.color,
          back,
          thick: link.value * unit,
          stops,
        },
      ]
    }),
  }
}

/** Half the width of a node, and room beside it. */
export const BAR = 5

/** Where a column stands, in pixels. */
export const columnAt = (column: number, columns: number, width: number) =>
  columns < 2 ? width / 2 : BAR + (column / (columns - 1)) * (width - 2 * BAR)

/** An S-curve through the stops of a flow, moved down by `aside`. */
export function pathOf(
  stops: readonly { x: number; y: number }[],
  aside: number,
  steps = 16,
): Point[] {
  const path: Point[] = []
  stops.forEach(({ x, y }, i) => {
    const before = stops[i - 1]
    if (!before) {
      path.push([x + BAR, y + aside])
      return
    }
    const [ax, ay] = [before.x + BAR, before.y + aside]
    const [bx, by] = [x - BAR, y + aside]
    const middle = (ax + bx) / 2
    for (let k = i > 1 ? 0 : 1; k <= steps; k++) {
      const t = k / steps
      const s = 1 - t
      path.push([
        s ** 3 * ax + 3 * s * s * t * middle + 3 * s * t * t * middle + t ** 3 * bx,
        s * s * (1 + 2 * t) * ay + t * t * (3 - 2 * t) * by,
      ])
    }
  })
  return path
}

export type Hit = { kind: 'node' | 'flow'; key: string } | null

/** The node or the flow at a place in the picture. */
export function hit(model: SankeyModel, width: number, x: number, y: number): Hit {
  for (const { id, column, top, height } of model.nodes) {
    const beside = Math.abs(x - columnAt(column, model.columns, width))
    if (beside < BAR + 7 && y > top - 4 && y < top + height + 4) return { kind: 'node', key: id }
  }
  let best: Hit = null
  let least = Number.POSITIVE_INFINITY
  for (const { key, stops, thick } of model.flows) {
    stops.forEach((stop, i) => {
      const next = stops[i + 1]
      if (!next) return
      const from = columnAt(stop.column, model.columns, width)
      const to = columnAt(next.column, model.columns, width)
      if (x < from || x > to) return
      const path = pathOf(
        [
          { x: from, y: stop.y },
          { x: to, y: next.y },
        ],
        0,
      )
      const at = path.findIndex(([px]) => px >= x)
      const [bx, by] = path[at < 0 ? path.length - 1 : at] ?? [x, y]
      const [ax, ay] = path[Math.max(0, at - 1)] ?? [bx, by]
      const middle = bx > ax ? ay + ((by - ay) * (x - ax)) / (bx - ax) : by
      const far = Math.abs(y - middle)
      if (far > thick / 2 + 4 || far >= least) return
      least = far
      best = { kind: 'flow', key }
    })
  }
  return best
}
