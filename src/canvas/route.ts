import { curve, type Point } from '../engine/geometry'
import type { CanvasDirection } from './arrange'
import { type Box, type CanvasPoint, clamp } from './geometry'
import { spreadLanes } from './lanes'
import { type Attach, type Found, findWay, type Gate, meets, type Side } from './way'

export type CanvasRoute = 'square' | 'curve'

export interface RouteEnd {
  /** The node, or the folded group that stands for it. */
  id: string
  box: Box
  /** Middle of the row it is about, from the top of the box. */
  row?: number | undefined
  /** The side it has to be on. Left out, the best one is found. */
  side?: Side | undefined
  /** Space between the box and the end of the link. */
  away: number
}

export interface RouteLink {
  key: string
  from: RouteEnd
  to: RouteEnd
}

export interface Route {
  from: Attach
  to: Attach
  path: readonly Point[]
}

interface RouteOptions {
  style: CanvasRoute
  direction: CanvasDirection
  /** Goes around nothing but the nodes it joins. For very many links that change in every frame. */
  rough?: boolean | undefined
}

const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }
const LEAVES: Record<CanvasDirection, Side> = {
  right: 'right',
  left: 'left',
  down: 'bottom',
  up: 'top',
}
const flat = (side: Side) => side === 'left' || side === 'right'

/** Rounds the corners of a line that only turns squarely, so that strands beside each other stay so. */
const ROUND = 7
/** The widest a soft bend gets. */
const SOFT = 220

function gatesOf({ box, row, side, away }: RouteEnd, wanted: Side, shift: number): Gate[] {
  const { x, y, width, height } = box
  const sides: readonly Side[] = side
    ? [side]
    : row === undefined
      ? ['right', 'left', 'bottom', 'top']
      : ['right', 'left']
  return sides.map((one) => {
    const cost =
      one === wanted || side ? 0 : row !== undefined ? 6 : one === OPPOSITE[wanted] ? 110 : 70
    if (!flat(one)) {
      const at = one === 'top' ? y - away : y + height + away
      return { x: x + width / 2 + shift, y: at, side: one, cost }
    }
    const at = one === 'left' ? x - away : x + width + away
    return { x: at, y: y + (row ?? height / 2) + shift, side: one, cost }
  })
}

/** Space between links that join the same two places, with all of them on the sides of both. */
function stepOf(ends: readonly RouteEnd[], count: number): number {
  const room = ends.map(({ box: { width, height }, row }) =>
    row === undefined ? Math.min(width, height) : 2 * Math.min(row, height - row),
  )
  return clamp((Math.min(...room) - 12) / Math.max(1, count - 1), 0, 12)
}

/** Rounds every corner by as much as there is room for. */
function round(corners: readonly CanvasPoint[], most: number): Point[] {
  const path: Point[] = []
  corners.forEach(({ x, y }, i) => {
    const [before, after] = [corners[i - 1], corners[i + 1]]
    if (!before || !after) {
      path.push([x, y])
      return
    }
    const far = (other: CanvasPoint) => Math.abs(other.x - x) + Math.abs(other.y - y)
    const radius = Math.min(
      most,
      far(before) / (i === 1 ? 1 : 2),
      far(after) / (i === corners.length - 2 ? 1 : 2),
    )
    if (radius < 0.5) {
      path.push([x, y])
      return
    }
    const towards = (other: CanvasPoint): Point => {
      const part = radius / far(other)
      return [x + (other.x - x) * part, y + (other.y - y) * part]
    }
    const [[ax, ay], [bx, by]] = [towards(before), towards(after)]
    const steps = Math.max(4, Math.round(radius / 2))
    for (let step = 0; step <= steps; step++) {
      const t = step / steps
      const s = 1 - t
      path.push([s * s * ax + 2 * s * t * x + t * t * bx, s * s * ay + 2 * s * t * y + t * t * by])
    }
  })
  return path
}

/** Whether a soft bend stays clear of the boxes. */
const clearOf = (path: readonly Point[], boxes: readonly Box[]) =>
  boxes.every(({ x, y, width, height }) =>
    path.every(([px, py]) => px < x - 5 || px > x + width + 5 || py < y - 5 || py > y + height + 5),
  )

/** The same way in long soft bends. Each one takes the room it has, and less when a node is close. */
function bendSoftly(
  corners: readonly CanvasPoint[],
  level: boolean,
  boxes: readonly Box[],
): Point[] {
  // Written for links that leave to a side. The others are the same, lying down.
  const flip = ([x, y]: Point): Point => (level ? [x, y] : [y, x])
  const points = corners.map(({ x, y }) => flip([x, y]))
  const runsOn = (way: number) =>
    points.every(([x], i) => i === 0 || (x - (points[i - 1]?.[0] ?? x)) * way >= 0)
  const way = runsOn(1) ? 1 : -1
  // Bends in pairs need a line that ends as it started. One that comes back to where it came from
  // turns around in one bend.
  if (points.length % 2 === 1 || !runsOn(way)) return round(corners, 44)
  const [first, last] = [points[0], points.at(-1)]
  const path: Point[] = first ? [first] : []
  for (let i = 1; i < points.length - 2; i += 2) {
    const [start, a, b, end] = points.slice(i - 1, i + 3)
    if (!start || !a || !b || !end) continue
    let half = Math.min(
      Math.abs(a[0] - start[0]) / (i === 1 ? 1 : 2),
      Math.abs(end[0] - b[0]) / (i + 3 === points.length ? 1 : 2),
      SOFT,
    )
    const reach = [flip([a[0] - half, a[1]]), flip([b[0] + half, b[1]])].map(([x, y]) => ({ x, y }))
    const close = boxes.filter((box) => meets(reach, box, 8))
    const bend = () => curve([a[0] - way * half, a[1]], [b[0] + way * half, b[1]])
    for (let tries = 0; tries < 8 && !clearOf(bend().map(flip), close); tries++) half *= 0.7
    path.push(...bend())
  }
  if (last) path.push(last)
  return path.map(flip)
}

const sameBox = (a: Box | undefined, b: Box) =>
  a?.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

interface Known {
  ends: string
  way: Found
}

/** Finds the lines of links, and remembers those that nothing has got in the way of. */
export class Router {
  #known = new Map<string, Known>()

  /**
   * The lines of these links. They leave the sides that suit them best, go around every box, and
   * never lie on each other, unless they lead to the same place.
   */
  route(
    links: readonly RouteLink[],
    boxes: ReadonlyMap<string, Box>,
    { style, direction, rough = false }: RouteOptions,
  ): Map<string, Route> {
    const [leaves, arrives] = [LEAVES[direction], OPPOSITE[LEAVES[direction]]]
    // Links between the same two places would lie on top of each other, also when they run back.
    const twins = new Map<string, string[]>()
    const placeOf = ({ id, row }: RouteEnd) => `${id} ${row ?? ''}`
    const pairOf = ({ from, to }: RouteLink) => [placeOf(from), placeOf(to)].sort().join('\n')
    for (const link of links) {
      const pair = twins.get(pairOf(link))
      if (pair) pair.push(link.key)
      else twins.set(pairOf(link), [link.key])
    }

    const ways = links.map((link) => {
      const { key, from, to } = link
      const pair = twins.get(pairOf(link)) ?? []
      let shift = (pair.indexOf(key) - (pair.length - 1) / 2) * stepOf([from, to], pair.length)
      const loops = from.id === to.id
      const ends = JSON.stringify([direction, shift, from, to])
      const known = this.#known.get(key)
      if (known?.ends === ends && this.#stands(known.way, boxes)) return known.way
      let gates = [gatesOf(from, leaves, shift), gatesOf(to, arrives, shift)]
      if (loops) {
        // Out and back on one side, a little apart when both ends are about the same row.
        if (from.row === to.row) shift = 9
        gates = [gatesOf({ ...from, side: from.side ?? leaves }, leaves, -shift)]
        gates.push(gatesOf({ ...to, side: to.side ?? leaves }, leaves, shift))
      }
      const [starts = [], goals = []] = gates
      const own = [from.id, to.id]
      if (rough)
        return findWay(starts, goals, own, new Map([from, to].map((one) => [one.id, one.box])))
      const way = findWay(starts, goals, own, boxes)
      this.#known.set(key, { ends, way })
      return way
    })

    // Lanes move corners, and what is remembered has to stay as it was found.
    const drawn = ways.map(({ from, to, corners }) => ({
      from,
      to,
      corners: corners.map(({ x, y }) => ({ x, y })),
    }))
    const bundles = links.map(({ to }, i) => {
      const { x, y } = drawn[i]?.to ?? { x: 0, y: 0 }
      return `${to.id} ${x} ${y}`
    })
    const all = [...boxes.values()]
    spreadLanes(drawn, bundles, all)
    return new Map(
      links.flatMap(({ key }, i): [string, Route][] => {
        const way = drawn[i]
        if (!way || way.corners.length < 2) return []
        const { from, to, corners } = way
        const path =
          style === 'curve' ? bendSoftly(corners, flat(from.side), all) : round(corners, ROUND)
        return [[key, { from, to, path }]]
      }),
    )
  }

  /** Forgets links that are gone. */
  keep(keys: ReadonlySet<string>): void {
    for (const key of this.#known.keys()) if (!keys.has(key)) this.#known.delete(key)
  }

  #stands({ corners, around }: Found, boxes: ReadonlyMap<string, Box>): boolean {
    for (const [id, box] of around) if (!sameBox(boxes.get(id), box)) return false
    for (const [id, box] of boxes) if (!around.has(id) && meets(corners, box, 13)) return false
    return true
  }
}
