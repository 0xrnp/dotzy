import { type Box, type CanvasPoint, overlaps, union } from './geometry'

export type Side = 'left' | 'right' | 'top' | 'bottom'

/** Where a link leaves a node, or arrives at it. */
export interface Attach extends CanvasPoint {
  side: Side
}

/** One of the places where a link may be joined to a node. */
export interface Gate extends Attach {
  /** What it costs to use this one, in pixels of way. */
  cost: number
}

export interface Way {
  from: Attach
  to: Attach
  /** Where it turns, with both ends. Every piece is level or upright. */
  corners: CanvasPoint[]
}

/** Straight piece at both ends of a link, for what is drawn there. */
const STUB = 24
/** Space between a link and a node that it passes. */
const CLEAR = 14
/** What a corner costs, in pixels of way. */
const BEND = 44

const OUT: Record<Side, readonly [x: number, y: number]> = {
  left: [-1, 0],
  right: [1, 0],
  top: [0, -1],
  bottom: [0, 1],
}

/** 0 for a side that links leave level, 1 for one that they leave upright. */
const axisOf = ({ side }: Attach) => (OUT[side][0] === 0 ? 1 : 0)

/** The end of the straight piece. Two nodes that stand close share the space between them. */
function outside({ x, y, side }: Gate, boxes: Iterable<Box>): CanvasPoint {
  const [dx, dy] = OUT[side]
  let free = 2 * STUB
  for (const box of boxes) {
    if (dx !== 0 && y > box.y && y < box.y + box.height) {
      const far = dx > 0 ? box.x - x : x - box.x - box.width
      if (far >= 0) free = Math.min(free, far)
    }
    if (dy !== 0 && x > box.x && x < box.x + box.width) {
      const far = dy > 0 ? box.y - y : y - box.y - box.height
      if (far >= 0) free = Math.min(free, far)
    }
  }
  return { x: x + (dx * free) / 2, y: y + (dy * free) / 2 }
}

/** How far outside a box a point lies. */
const apart = ({ x, y }: CanvasPoint, box: Box) =>
  Math.max(box.x - x, x - box.x - box.width, box.y - y, y - box.y - box.height)

/** Each number once, in order, and where to find it. */
function lines(values: readonly number[]) {
  const at = Float64Array.from(new Set(values)).sort()
  const turns = new Map<number, number>()
  for (const [i, value] of at.entries()) turns.set(value, i)
  return { at, turn: (value: number) => turns.get(value) ?? 0 }
}

/** A list that always gives the least one first. */
class Queue {
  readonly #costs: number[] = []
  readonly #states: number[] = []
  add(cost: number, state: number): void {
    const [costs, states] = [this.#costs, this.#states]
    let at = costs.length
    while (at > 0) {
      const up = (at - 1) >> 1
      const above = costs[up] ?? 0
      if (above <= cost) break
      costs[at] = above
      states[at] = states[up] ?? 0
      at = up
    }
    costs[at] = cost
    states[at] = state
  }
  take(): readonly [cost: number, state: number] | null {
    const [costs, states] = [this.#costs, this.#states]
    const [cost, state] = [costs[0], states[0]]
    const [lastCost, lastState] = [costs.pop(), states.pop()]
    if (cost === undefined || state === undefined) return null
    if (costs.length > 0 && lastCost !== undefined && lastState !== undefined) {
      let at = 0
      for (;;) {
        let down = 2 * at + 1
        if (down >= costs.length) break
        if ((costs[down + 1] ?? Number.POSITIVE_INFINITY) < (costs[down] ?? 0)) down++
        const below = costs[down] ?? 0
        if (below >= lastCost) break
        costs[at] = below
        states[at] = states[down] ?? 0
        at = down
      }
      costs[at] = lastCost
      states[at] = lastState
    }
    return [cost, state]
  }
}

interface Start {
  gate: Gate
  at: CanvasPoint
}

/**
 * The shortest way with the fewest corners between two of the gates, around these boxes. It only
 * needs to turn on lines beside a box or level with a gate, so those lines are all it looks at.
 */
function search(
  starts: readonly Start[],
  goals: readonly Start[],
  boxes: readonly Box[],
): Way | null {
  const ends = [...starts, ...goals].map(({ at }) => at)
  const blocks = boxes.map((box) => {
    // Never so wide that an end of the link is inside.
    const clear = Math.max(0, Math.min(CLEAR, ...ends.map((at) => apart(at, box))))
    return {
      left: box.x - clear,
      right: box.x + box.width + clear,
      top: box.y - clear,
      bottom: box.y + box.height + clear,
    }
  })
  const { at: xs, turn: column } = lines([
    ...ends.map(({ x }) => x),
    ...blocks.flatMap((b) => [b.left, b.right]),
  ])
  const { at: ys, turn: row } = lines([
    ...ends.map(({ y }) => y),
    ...blocks.flatMap((b) => [b.top, b.bottom]),
  ])
  const wide = xs.length
  const cells = wide * ys.length

  // Whether something is in the way to the next line on the right, and to the next one below.
  const shutX = new Uint8Array(cells)
  const shutY = new Uint8Array(cells)
  for (const { left, right, top, bottom } of blocks) {
    const [x0, x1] = [column(left), column(right)]
    const [y0, y1] = [row(top), row(bottom)]
    for (let y = y0 + 1; y < y1; y++) shutX.fill(1, y * wide + x0, y * wide + x1)
    for (let y = y0; y < y1; y++) shutY.fill(1, y * wide + x0 + 1, y * wide + x1)
  }

  // Two states for every crossing of lines: reached level, and reached upright.
  const costs = new Float64Array(cells * 2).fill(Number.POSITIVE_INFINITY)
  const came = new Int32Array(cells * 2).fill(-1)
  const queue = new Queue()
  const targets = goals.map(({ gate, at }) => ({
    cell: row(at.y) * wide + column(at.x),
    axis: axisOf(gate),
    at,
    cost: gate.cost,
  }))
  // Among very many boxes a good way that is found soon is better than the best one.
  const haste = cells > CROWD ? HASTE : 1
  /** The least that is still to come: the straight distance, and the corners that it needs. */
  const left = (x: number, y: number, axis: number) => {
    let least = Number.POSITIVE_INFINITY
    for (const { at, cost, axis: last } of targets) {
      const isOnLine = axis === 0 ? y === at.y : x === at.x
      const turns = axis !== last ? 1 : isOnLine ? 0 : 2
      least = Math.min(least, Math.abs(at.x - x) + Math.abs(at.y - y) + cost + turns * BEND)
    }
    return least
  }
  const reach = (state: number, cost: number, before: number) => {
    if (cost >= (costs[state] ?? 0)) return
    costs[state] = cost
    came[state] = before
    const cell = state >> 1
    const [x, y] = [xs[cell % wide] ?? 0, ys[Math.floor(cell / wide)] ?? 0]
    queue.add(cost + left(x, y, state & 1) * haste, state)
  }
  for (const { gate, at } of starts)
    reach((row(at.y) * wide + column(at.x)) * 2 + axisOf(gate), gate.cost, -1)

  let best = { cost: Number.POSITIVE_INFINITY, state: -1, goal: -1 }
  for (let next = queue.take(); next; next = queue.take()) {
    const [bound, state] = next
    if (bound >= best.cost) break
    const cell = state >> 1
    const axis = state & 1
    const cost = costs[state] ?? 0
    targets.forEach((target, goal) => {
      if (target.cell !== cell) return
      const total = cost + target.cost + (target.axis === axis ? 0 : BEND)
      if (total < best.cost) best = { cost: total, state, goal }
    })
    const x = cell % wide
    const y = Math.floor(cell / wide)
    const [here, high] = [xs[x] ?? 0, ys[y] ?? 0]
    const flat = cost + (axis === 0 ? 0 : BEND)
    const steep = cost + (axis === 1 ? 0 : BEND)
    if (x + 1 < wide && !shutX[cell]) reach((cell + 1) * 2, flat + (xs[x + 1] ?? 0) - here, state)
    if (x > 0 && !shutX[cell - 1]) reach((cell - 1) * 2, flat + here - (xs[x - 1] ?? 0), state)
    if (y + 1 < ys.length && !shutY[cell])
      reach((cell + wide) * 2 + 1, steep + (ys[y + 1] ?? 0) - high, state)
    if (y > 0 && !shutY[cell - wide])
      reach((cell - wide) * 2 + 1, steep + high - (ys[y - 1] ?? 0), state)
  }

  const goal = goals[best.goal]
  if (!goal) return null
  const corners: CanvasPoint[] = [{ x: goal.gate.x, y: goal.gate.y }]
  let first = best.state
  for (let state = best.state; state >= 0; state = came[state] ?? -1) {
    const cell = state >> 1
    corners.push({ x: xs[cell % wide] ?? 0, y: ys[Math.floor(cell / wide)] ?? 0 })
    first = state
  }
  const begin = corners.at(-1)
  const start = starts.find(
    ({ gate, at }) => at.x === begin?.x && at.y === begin.y && axisOf(gate) === (first & 1),
  )
  if (!start) return null
  corners.push({ x: start.gate.x, y: start.gate.y })
  return { from: start.gate, to: goal.gate, corners: straighten(corners.reverse()) }
}

/** Leaves out the points between two others on one line. */
function straighten(points: readonly CanvasPoint[]): CanvasPoint[] {
  const kept: CanvasPoint[] = []
  for (const point of points) {
    const [before, last] = [kept.at(-2), kept.at(-1)]
    if (last && last.x === point.x && last.y === point.y) continue
    if (
      before &&
      last &&
      ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    )
      kept.pop()
    kept.push(point)
  }
  return kept
}

/** Whether a way runs through a box, or closer to it than this. */
export function meets(corners: readonly CanvasPoint[], box: Box, clear: number): boolean {
  const [left, right] = [box.x - clear, box.x + box.width + clear]
  const [top, bottom] = [box.y - clear, box.y + box.height + clear]
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]]
    if (!a || !b) continue
    if (
      Math.min(a.x, b.x) < right &&
      Math.max(a.x, b.x) > left &&
      Math.min(a.y, b.y) < bottom &&
      Math.max(a.y, b.y) > top
    )
      return true
  }
  return false
}

/** In a crowd it is quicker to look at all that is there than to run into it one by one. */
const PATIENCE = 4
/** Crossings of lines that make a crowd, and how much straight ahead counts in one. */
const CROWD = 6000
const HASTE = 1.5
/** Shares `CLEAR` a little, so that a way exactly beside a box is not in its way. */
const NEAR = CLEAR - 1

export interface Found extends Way {
  /** The boxes it was led around. As long as these stay, and no other one is hit, it stays. */
  around: ReadonlyMap<string, Box>
}

/**
 * Leads a link around everything. It starts with nothing in the way and adds only what it hits,
 * because most links pass a few of hundreds of boxes.
 */
export function findWay(
  from: readonly Gate[],
  to: readonly Gate[],
  own: readonly string[],
  boxes: ReadonlyMap<string, Box>,
): Found {
  const starts = from.map((gate) => ({ gate, at: outside(gate, boxes.values()) }))
  const goals = to.map((gate) => ({ gate, at: outside(gate, boxes.values()) }))
  const around = new Map<string, Box>()
  const add = (id: string) => {
    const box = boxes.get(id)
    if (box) around.set(id, box)
  }
  own.forEach(add)
  let way = search(starts, goals, [...around.values()])
  for (let tries = 1; way; tries++) {
    const { corners } = way
    const hit = [...boxes].filter(([id, box]) => !around.has(id) && meets(corners, box, NEAR))
    if (hit.length === 0) return { ...way, around }
    for (const [id] of hit) add(id)
    if (tries >= PATIENCE) {
      const all = union(corners.map(({ x, y }) => ({ x, y, width: 0, height: 0 })))
      if (all) for (const [id, box] of boxes) if (overlaps(box, all)) add(id)
    }
    const next = search(starts, goals, [...around.values()])
    if (!next) break
    way = next
  }
  if (way) return { ...way, around }
  // Shut in on all sides. Straight through is still better than nothing.
  const [a, b] = [starts[0], goals[0]]
  const nowhere: Attach = { x: 0, y: 0, side: 'right' }
  if (!a || !b) return { from: nowhere, to: nowhere, corners: [], around }
  const turn = { x: (a.at.x + b.at.x) / 2, y: (a.at.y + b.at.y) / 2 }
  const level = a.gate.side === 'left' || a.gate.side === 'right'
  const corners = level
    ? [a.gate, { x: turn.x, y: a.gate.y }, { x: turn.x, y: b.gate.y }, b.gate]
    : [a.gate, { x: a.gate.x, y: turn.y }, { x: b.gate.x, y: turn.y }, b.gate]
  return {
    from: a.gate,
    to: b.gate,
    corners: straighten(corners.map(({ x, y }) => ({ x, y }))),
    around,
  }
}
