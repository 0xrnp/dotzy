import { makeTrack, type Point, spotAt } from '../engine/geometry'
import { bend, leave, type Size } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { arrange, linkKey, place } from '../wire-graph/layout'

export interface Spot {
  id: string
  x?: number | undefined
  y?: number | undefined
}

export interface Join {
  key: string
  from: string
  to: string
}

/** Room around the picture for badges and the light of a wire. */
const EDGE = 12
/** Shortest piece of a wire that still shows what it does, beside the weight on it. */
const WIRE = 44
/** Smallest space between two nodes without a link. */
const APART = 12
/** The two closest nodes do not get further apart than this, however much room there is. */
const FAR = 190
/** Space between a node and the end of its wire. */
const AWAY = 4
/** How far a wire bows out, as a share of its length and at most. */
const BOW = { share: 0.2, most: 44 }

/**
 * Weights stand a little before the middle, because two links often cross in their middles.
 * Counted along the link as it was given, so the weight stays when the light runs the other way.
 */
function labelsOf(paths: ReadonlyMap<string, readonly Point[]>): Map<string, Point> {
  return new Map(
    [...paths].map(([key, path]): [string, Point] => {
      const track = makeTrack(path)
      const { x, y } = spotAt(track, track.length * 0.44, { x: 0, y: 0, nx: 0, ny: 0 })
      return [key, [x, y]]
    }),
  )
}

export const hasPlaces = (spots: readonly Spot[]) =>
  spots.length > 0 && spots.every(({ x, y }) => x !== undefined && y !== undefined)

/** Straight lines between nodes that have a place of their own. Only the proportions of x and y count. */
export function arrangeFree(
  spots: readonly Spot[],
  joins: readonly Join[],
  directed: boolean,
  sizes: Sizes,
  room: number,
): Plan {
  const at = spots.map(({ id, x = 0, y = 0 }) => ({ id, x, y }))
  const left = Math.min(...at.map(({ x }) => x))
  const top = Math.min(...at.map(({ y }) => y))
  const across = Math.max(...at.map(({ x }) => x)) - left
  const down = Math.max(...at.map(({ y }) => y)) - top
  const size = at.map(({ id }) => sizes.node(id))
  const wide = Math.max(0, ...size.map(({ width }) => width))
  const tall = Math.max(0, ...size.map(({ height }) => height))

  const linked = new Map(joins.map(({ key, from, to }) => [linkKey({ from, to }), key]))
  let closest = Number.POSITIVE_INFINITY
  // The smallest scale at which nodes stand clear of each other, and every wire can be seen.
  let least = 0
  at.forEach((a, i) => {
    for (const [n, b] of at.slice(i + 1).entries()) {
      const dx = Math.abs(a.x - b.x)
      const dy = Math.abs(a.y - b.y)
      const far = Math.hypot(dx, dy)
      const [one, other] = [size[i], size[i + 1 + n]]
      if (far === 0 || !one || !other) continue
      closest = Math.min(closest, far)
      const clearX = ((one.width + other.width) / 2 + APART) / dx
      const clearY = ((one.height + other.height) / 2 + APART) / dy
      least = Math.max(least, Math.min(clearX, clearY))
      const key =
        linked.get(linkKey({ from: a.id, to: b.id })) ??
        linked.get(linkKey({ from: b.id, to: a.id }))
      if (key === undefined) continue
      const inside = ({ width, height }: Size) =>
        Math.min(width / 2 / (dx / far), height / 2 / (dy / far))
      least = Math.max(least, (inside(one) + inside(other) + WIRE + sizes.label(key).width) / far)
    }
  })
  const inner = room - wide - 2 * EDGE
  const most = Number.isFinite(closest) ? FAR / closest : 1
  const scale = Math.max(least, Math.min(most, across > 0 ? inner / across : most))
  const width = Math.max(room, across * scale + wide + 2 * EDGE)
  const start = (width - across * scale) / 2
  const nodes = new Map(
    at.map(({ id, x, y }): [string, Point] => [
      id,
      [start + (x - left) * scale, EDGE + tall / 2 + (y - top) * scale],
    ]),
  )

  const centre: Point = [width / 2, EDGE + tall / 2 + (down * scale) / 2]
  const taken = new Set(joins.map(({ from, to }) => linkKey({ from, to })))
  const paths = new Map<string, Point[]>()
  for (const { key, from, to } of joins) {
    const a = nodes.get(from)
    const b = nodes.get(to)
    if (!a || !b) continue
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const far = Math.hypot(dx, dy) || 1
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const [nx, ny] = [dy / far, -dx / far]
    // Away from the middle of the picture. Two that lead to each other bow to their own sides.
    const answered = directed && taken.has(linkKey({ from: to, to: from }))
    const out = answered || (x - centre[0]) * nx + (y - centre[1]) * ny >= 0 ? 1 : -1
    const bow = Math.min(BOW.most, far * BOW.share) * out
    const top: Point = [x + nx * bow, y + ny * bow]
    paths.set(
      key,
      bend(leave(a, sizes.node(from), top, AWAY), top, leave(b, sizes.node(to), top, AWAY)),
    )
  }
  const height = down * scale + tall + 2 * EDGE
  return { width, height, nodes, paths, labels: labelsOf(paths) }
}

/** From left to right, the way a `WireGraph` does it. */
export function arrangeByLinks(
  spots: readonly Spot[],
  joins: readonly Join[],
  directed: boolean,
): (sizes: Sizes, room: number) => Plan {
  // Without directions the order of the nodes decides, so nothing has to run backwards.
  const order = new Map(spots.map(({ id }, i) => [id, i]))
  const turned = (join: Join) =>
    !directed && (order.get(join.from) ?? 0) > (order.get(join.to) ?? 0)
  const edges = joins.map((join) =>
    turned(join) ? { from: join.to, to: join.from } : { from: join.from, to: join.to },
  )
  const arrangement = arrange(
    spots.map(({ id }) => id),
    edges,
  )
  return (sizes, room) => {
    const widths = new Map(spots.map(({ id }) => [id, sizes.node(id).width]))
    const { width, height, names, paths: lines } = place(arrangement, widths, room)
    const nodes = [...names].map(([id, [x, y]]): [string, Point] => {
      return [id, [x + sizes.node(id).width / 2, y]]
    })
    const paths = new Map(
      joins.map((join, i): [string, readonly Point[]] => {
        const edge = edges[i]
        const path = (edge && lines.get(linkKey(edge))) ?? []
        return [join.key, turned(join) ? path.toReversed() : path]
      }),
    )
    return { width, height, nodes: new Map(nodes), paths, labels: labelsOf(paths) }
  }
}
