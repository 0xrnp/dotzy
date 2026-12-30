import { spread } from '../chart/scale'
import type { Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import { amountOf, field, textAt, uniqueKeys } from '../plot/read'

export interface ChordDiagramFlow {
  /** A name. */
  from: string
  /** Another name, or the same one for what stays there. */
  to: string
  /** How much flows. What is nothing, below zero or missing is left out. */
  value: number | null | undefined
}

/** A square of numbers. */
export interface ChordDiagramTable {
  names: readonly string[]
  /** A row for each name, with what flows from it to every name, in the same order. */
  values: readonly (readonly (number | null | undefined)[])[]
}

/** Every name, and what flows between two of them, by their places in the list of names. */
export interface CleanFlows {
  names: string[]
  flows: [from: number, to: number, value: number][]
}

export interface Arc {
  key: string
  label: string
  /** Its place among the names of the page. `null` for the one that stands for the smallest. */
  name: number | null
  /** What leaves it for others, what comes from others, and what stays. */
  out: number
  in: number
  self: number
  /** Angles, clockwise from the top. */
  start: number
  end: number
}

/** What flows between two arcs, or from one to itself. */
export interface Pair {
  key: string
  /** Places in the list of arcs. The same for what stays. */
  a: number
  b: number
  /** From `a` to `b`, and back. */
  there: number
  back: number
  /** The parts of both arcs where it begins and ends, as wide as what leaves there. */
  atA: readonly [number, number]
  atB: readonly [number, number]
}

export interface RingModel {
  arcs: readonly Arc[]
  pairs: readonly Pair[]
  /** How many names the last arc stands for. */
  others: number
}

/** Names that are drawn at most. Of more, the smallest stand together. */
const MOST = 12
/** Space between two arcs, and the shortest arc, as angles. */
const BETWEEN = 0.07
const LEAST = 0.06

export function readFlows(data: ChordDiagramTable | readonly ChordDiagramFlow[]): CleanFlows {
  const flows = new Map<string, [number, number, number]>()
  const add = (from: number, to: number, value: number) => {
    const known = flows.get(`${from} ${to}`)
    if (known) known[2] += value
    else flows.set(`${from} ${to}`, [from, to, value])
  }
  if ('names' in data) {
    const names = data.names.map(String)
    names.forEach((_, from) => {
      names.forEach((_, to) => {
        const value = amountOf(data.values[from]?.[to])
        if (value) add(from, to, value)
      })
    })
    return { names, flows: [...flows.values()] }
  }
  const places = new Map<string, number>()
  const placeOf = (name: string) => {
    const place = places.get(name) ?? places.size
    places.set(name, place)
    return place
  }
  for (const flow of data) {
    const value = amountOf(field(flow, 'value'))
    const [from, to] = [textAt(flow, 'from'), textAt(flow, 'to')]
    if (value && from !== undefined && to !== undefined) add(placeOf(from), placeOf(to), value)
  }
  return { names: [...places.keys()], flows: [...flows.values()] }
}

/** Lengths of the arcs. One that is too short to see gets a little from the others. */
function lengthsOf(amounts: readonly number[]): number[] {
  const room = 2 * Math.PI - amounts.length * BETWEEN
  const short = new Set<number>()
  for (;;) {
    const total = amounts.reduce((sum, amount, i) => (short.has(i) ? sum : sum + amount), 0)
    const unit = total > 0 ? (room - short.size * LEAST) / total : 0
    const next = amounts.findIndex((amount, i) => !short.has(i) && amount * unit < LEAST)
    if (next < 0) return amounts.map((amount, i) => (short.has(i) ? LEAST : amount * unit))
    short.add(next)
  }
}

export function readRing(
  { names, flows }: CleanFlows,
  othersName: (count: number) => string,
): RingModel {
  const sizes = names.map(() => 0)
  for (const [from, to, value] of flows) {
    sizes[from] = (sizes[from] ?? 0) + value
    if (to !== from) sizes[to] = (sizes[to] ?? 0) + value
  }
  const used = names.flatMap((_, i) => ((sizes[i] ?? 0) > 0 ? [i] : []))
  const bySize = used.toSorted((a, b) => (sizes[b] ?? 0) - (sizes[a] ?? 0))
  const kept = new Set(bySize.slice(0, used.length > MOST ? MOST - 1 : MOST))
  const others = used.length - kept.size
  const drawn = used.filter((i) => kept.has(i))
  const count = drawn.length + (others > 0 ? 1 : 0)
  const arcOf = new Map(drawn.map((name, i) => [name, i]))
  const at = (name: number) => arcOf.get(name) ?? count - 1

  const amounts = Array.from({ length: count }, () => Array.from({ length: count }, () => 0))
  for (const [from, to, value] of flows) {
    const row = amounts[at(from)]
    if (row) row[at(to)] = (row[at(to)] ?? 0) + value
  }
  const amount = (from: number, to: number) => amounts[from]?.[to] ?? 0
  const leaves = amounts.map((row) => row.reduce((sum, value) => sum + value, 0))
  const lengths = lengthsOf(leaves)

  const keys = uniqueKeys(names)
  let angle = BETWEEN / 2
  const parts = new Map<string, readonly [number, number]>()
  const arcs = lengths.map((length, i): Arc => {
    const start = angle
    angle += length + BETWEEN
    // The way round against the clock, so that what goes to a neighbour leaves on its side.
    const order = Array.from({ length: count - 1 }, (_, k) => (i - k - 1 + count) % count)
    order.splice(Math.floor(count / 2), 0, i)
    let part = start
    const leaving = leaves[i] ?? 0
    for (const to of order) {
      const wide = leaving > 0 ? (amount(i, to) / leaving) * length : 0
      // Where nothing leaves, all that comes meets in the middle.
      parts.set(
        `${i} ${to}`,
        leaving > 0 ? [part, part + wide] : [start + length / 2, start + length / 2],
      )
      part += wide
    }
    const self = amount(i, i)
    const name = drawn[i] ?? null
    return {
      key: name === null ? 'dz-others' : `name ${keys[name]}`,
      label: name === null ? othersName(others) : (names[name] ?? ''),
      name,
      out: leaving - self,
      in: amounts.reduce((sum, row, from) => (from === i ? sum : sum + (row[i] ?? 0)), 0),
      self,
      start,
      end: start + length,
    }
  })

  const pairs = arcs.flatMap((one, a) =>
    arcs.slice(a).flatMap((other, k): Pair[] => {
      const b = a + k
      const [there, back] = [amount(a, b), amount(b, a)]
      const atA = parts.get(`${a} ${b}`) ?? [0, 0]
      const atB = parts.get(`${b} ${a}`) ?? [0, 0]
      const key = `${one.key} ${other.key}`
      if (there + back === 0) return []
      if (a !== b) return [{ key, a, b, there, back, atA, atB }]
      const middle = (atA[0] + atA[1]) / 2
      return [{ key, a, b, there, back, atA: [atA[0], middle], atB: [middle, atA[1]] }]
    }),
  )
  return { arcs, pairs, others }
}

/** Width of an arc of dots, and the room between it and a name. */
export const BAND = 15
const BESIDE = 8
/** Height of a name. Two are never closer than this. */
export const NAME = 20

export const onRing = (angle: number, radius: number): Point => [
  Math.sin(angle) * radius,
  -Math.cos(angle) * radius,
]

/** A line between two places on the ring, seen from its middle. The further apart, the deeper. */
export function chord(from: number, to: number, radius: number): Point[] {
  const [ax, ay] = onRing(from, radius)
  const [bx, by] = onRing(to, radius)
  const turn = Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)))
  const pull = 1 - Math.min(0.75, 0.25 + turn * 0.6)
  return bend([ax, ay], [((ax + bx) / 2) * pull, ((ay + by) / 2) * pull], [bx, by], 24)
}

/** One wire of a bundle: `share` is its place in it, from 0 to 1. */
export const strand = (
  { atA, atB }: Pick<Pair, 'atA' | 'atB'>,
  share: number,
  radius: number,
): Point[] => chord(atA[0] + (atA[1] - atA[0]) * share, atB[1] - (atB[1] - atB[0]) * share, radius)

export interface NamePlace {
  /** From the middle of the ring. `x` is where the name begins, on its side. */
  x: number
  y: number
  left: boolean
}

export interface Names {
  places: readonly NamePlace[]
  height: number
}

/** Names stand beside their arcs, one under the other on each side, so that none touches another. */
export function placeNames(arcs: readonly Arc[], radius: number): Names {
  const clear = radius + BAND + BESIDE
  const wanted = arcs.map(({ start, end }) => onRing((start + end) / 2, clear))
  const sides = [false, true].map((left) => wanted.flatMap(([x], i) => (x < 0 === left ? [i] : [])))
  const most = Math.max(...sides.map((side) => side.length))
  const height = Math.max(2 * clear + NAME, most * NAME)
  const places: NamePlace[] = arcs.map(() => ({ x: 0, y: 0, left: false }))
  sides.forEach((side, k) => {
    const tops = spread(
      side.map((i) => (wanted[i]?.[1] ?? 0) + (height - NAME) / 2),
      NAME,
      height - NAME,
    )
    side.forEach((i, at) => {
      const y = (tops[at] ?? 0) - (height - NAME) / 2
      const near = Math.max(0, Math.abs(y) - NAME / 2)
      const x = Math.max(4, Math.sqrt(Math.max(0, clear ** 2 - near ** 2)))
      places[i] = { x, y, left: k === 1 }
    })
  })
  return { places, height }
}

export type Hit = { kind: 'arc' | 'pair'; at: number } | null

/** What is at a place, counted from the middle of the ring. */
export function hitRing(
  { arcs, pairs }: RingModel,
  { places }: Names,
  radius: number,
  x: number,
  y: number,
): Hit {
  const far = Math.hypot(x, y)
  if (far > radius + BAND + BESIDE / 2) {
    const at = places.findIndex(
      (name) =>
        Math.abs(name.y - y) <= NAME / 2 && name.left === x < 0 && Math.abs(x) >= name.x - BESIDE,
    )
    return at < 0 ? null : { kind: 'arc', at }
  }
  if (far > radius - 4) {
    const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)
    const room = BETWEEN / 2
    const at = arcs.findIndex(({ start, end }) => angle >= start - room && angle <= end + room)
    return at < 0 ? null : { kind: 'arc', at }
  }
  let best: Hit = null
  let least = 1
  pairs.forEach((pair, at) => {
    const [left, middle, right] = [0, 0.5, 1].map((share) => strand(pair, share, radius))
    middle?.forEach(([mx, my], i) => {
      const [ax, ay] = left?.[i] ?? [mx, my]
      const [bx, by] = right?.[i] ?? [mx, my]
      const half = Math.hypot(bx - ax, by - ay) / 2
      const near = Math.hypot(mx - x, my - y) / (half + radius / 20)
      if (near >= least) return
      least = near
      best = { kind: 'pair', at }
    })
  })
  return best
}
