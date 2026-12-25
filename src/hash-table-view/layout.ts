import { curve, type Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export const KEY = 'key'
export const HEAD = 'head'
export const HASH = 'hash'
/** As wide as the longest sum on the wire, so the table stands still. */
export const ROOM = 'room'
/** The sum where no wire carries it. */
export const SUM = 'sum'
export const bucketKey = (bucket: number) => `bucket ${bucket}`
export const itemKey = (key: string) => `item ${key}`
/** The wire to a key from the one before it in the chain. */
export const chainKey = (key: string) => `chain ${key}`
export const hopKey = (nth: number) => `hop ${nth}`

export interface HashShape {
  /** Keys by bucket, each with the first one of its chain first. */
  buckets: readonly (readonly string[])[]
  /**
   * Buckets that were looked at one after another, the one that the hash leads to first. No wire
   * leads to one that is not among `buckets`.
   */
  probes: readonly number[]
  /** What any frame needs, so that the picture keeps its size. */
  most: { buckets: number; chain: number; hops: boolean }
}

/** Between two buckets above each other. */
const ROW = 6
/** The wire between two keys in a chain. */
const CHAIN = 40
const EDGE = 8
const AWAY = 7
const REACH = { least: 60, most: 220 }
/** How far a wire goes to the side that leads to another bucket. */
const HOP = 34
/** From top to bottom the wire runs down beside the table, with room for the key on it. */
const LANE = 70

/** The key, and the table beside it, or below it on a narrow page. */
export function arrangeHash(shape: HashShape, sizes: Sizes, room: number): Plan {
  const { buckets, probes, most } = shape
  const item = sizes.node(KEY)
  const head = sizes.node(HEAD)
  const sum = sizes.node(ROOM)
  const bucket = sizes.node(bucketKey(0))
  const row = Math.max(bucket.height, 1) + ROW
  const chains = (most.chain - 1) * (item.width + CHAIN)
  const table = bucket.width + Math.max(chains, most.hops ? HOP + 2 * AWAY : 0)
  const beside = room - 2 * EDGE - item.width - 2 * AWAY - table
  const isWide = beside >= sum.width + 2 * REACH.least
  const reach = Math.min(beside, sum.width + REACH.most)

  const lane = Math.min(LANE, item.width)
  const left = isWide ? EDGE + item.width + 2 * AWAY + reach : EDGE + lane + AWAY
  const above = head.height + 6
  const top = isWide ? above : EDGE + item.height + 26 + above
  const height = top + most.buckets * row - ROW + EDGE
  const width = isWide
    ? left + table + EDGE
    : Math.max(room, left + table + EDGE, 2 * EDGE + item.width + 10 + sum.width)
  const yOf = (at: number) => top + at * row + bucket.height / 2

  const key: Point = isWide
    ? [EDGE + item.width / 2, top + (buckets.length * row - ROW) / 2]
    : [EDGE + item.width / 2, EDGE + item.height / 2]
  const nodes = new Map<string, Point>([
    [KEY, key],
    [HEAD, [left + head.width / 2, top - 6 - head.height / 2]],
    [ROOM, [sum.width / 2, sum.height / 2]],
  ])
  const paths = new Map<string, readonly Point[]>()
  const labels = new Map<string, Point>()
  // The place is at the end of a bucket, behind its number.
  const first = left + bucket.width - item.width / 2
  buckets.forEach((chain, at) => {
    nodes.set(bucketKey(at), [left + bucket.width / 2, yOf(at)])
    chain.forEach((name, depth) => {
      const x = first + depth * (item.width + CHAIN)
      nodes.set(itemKey(name), [x, yOf(at)])
      if (depth > 0) {
        const end = x - item.width / 2 - 3
        paths.set(chainKey(name), [
          [end - CHAIN + 6, yOf(at)],
          [end, yOf(at)],
        ])
      }
    })
  })

  // Straight below the sum, so the light can be seen on both sides of it.
  const flat: Point = [key[0] + item.width / 2 + AWAY + REACH.least / 2 + sum.width + 6, key[1]]
  /** The middle of the sum, which is this wide. */
  const sumAt = (width: number): Point =>
    isWide ? [flat[0] - sum.width / 2 - 3, key[1]] : [EDGE + item.width + 10 + width / 2, key[1]]
  nodes.set(SUM, sumAt(sizes.node(SUM).width))

  const [home] = probes
  if (home !== undefined && home < buckets.length) {
    const y = yOf(home)
    if (isWide) {
      const start: Point = [key[0] + item.width / 2 + AWAY, key[1]]
      paths.set(HASH, [start, ...curve(flat, [left - AWAY, y])])
    } else {
      const x = EDGE + lane / 2
      const end = Math.max(key[1] + item.height / 2 + AWAY + 8, y - 16)
      paths.set(HASH, [
        [x, key[1] + item.height / 2 + AWAY],
        ...bend([x, end], [x, y], [left - AWAY, y]),
      ])
    }
    labels.set(HASH, sumAt(sizes.label(HASH).width))
  }
  const side = left + bucket.width + AWAY
  probes.slice(1).forEach((to, i) => {
    const from = probes[i] ?? 0
    if (Math.max(from, to) >= buckets.length) return
    const far = Math.min(2.6 * HOP, HOP + Math.abs(to - from) * 6)
    paths.set(
      hopKey(i),
      bend([side, yOf(from) + 4], [side + far, (yOf(from) + yOf(to)) / 2], [side, yOf(to) - 4]),
    )
  })
  return { width, height, nodes, paths, labels }
}
