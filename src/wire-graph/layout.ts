import { curve, type Point } from '../engine/geometry'

/** `to` depends on `from`, so a failure travels from left to right. */
export interface Edge {
  from: string
  to: string
}

/** One place in a column: a name, or the passage of a long link, which keeps it clear of names. */
export interface Slot {
  readonly column: number
  /** The name here, or null for a passage. */
  readonly node: string | null
}

export interface Route {
  readonly key: string
  readonly from: string
  readonly to: string
  /** The two names and the passages between them, in the direction of the link. */
  readonly slots: readonly Slot[]
}

export interface Arrangement {
  /** Left to right, each from top to bottom. */
  readonly columns: readonly (readonly Slot[])[]
  readonly routes: readonly Route[]
  /** What could not be drawn, in words for a developer. */
  readonly skipped: readonly string[]
}

export interface Placement {
  readonly width: number
  readonly height: number
  /** Left edge and vertical middle of every name. */
  readonly names: ReadonlyMap<string, Point>
  /** The line of every route, by its key. */
  readonly paths: ReadonlyMap<string, readonly Point[]>
}

export const linkKey = ({ from, to }: Edge) => JSON.stringify([from, to])

/** Decides columns, order and passages. Depends only on which names and links exist. */
export function arrange(ids: readonly string[], edges: readonly Edge[]): Arrangement {
  const skipped: string[] = []
  const nodes = new Set<string>()
  for (const id of ids) {
    if (nodes.has(id)) skipped.push(`node "${id}" is listed more than once`)
    nodes.add(id)
  }
  const links = new Map<string, Edge>()
  for (const edge of edges) {
    const name = `link "${edge.from}" to "${edge.to}"`
    const missing = [edge.from, edge.to].find((id) => !nodes.has(id))
    if (missing !== undefined) skipped.push(`${name} is ignored, there is no node "${missing}"`)
    else if (edge.from === edge.to) skipped.push(`${name} is ignored, a node cannot need itself`)
    else if (links.has(linkKey(edge))) skipped.push(`${name} is listed more than once`)
    else links.set(linkKey(edge), edge)
  }

  const columnOf = findColumns([...nodes], [...links.values()])
  const last = Math.max(0, ...columnOf.values())
  const columns: Slot[][] = Array.from({ length: nodes.size > 0 ? last + 1 : 0 }, () => [])
  const slotOf = new Map<string, Slot>()
  const slotAt = (column: number, node: string | null) => {
    const slot: Slot = { column, node }
    columns[column]?.push(slot)
    if (node !== null) slotOf.set(node, slot)
    return slot
  }
  for (const id of nodes) slotAt(columnOf.get(id) ?? 0, id)

  const routes: Route[] = []
  for (const [key, { from, to }] of links) {
    const start = slotOf.get(from)
    const end = slotOf.get(to)
    if (!start || !end) continue
    const step = Math.sign(end.column - start.column)
    const slots = [start]
    for (let c = start.column + step; c !== end.column; c += step) slots.push(slotAt(c, null))
    slots.push(end)
    routes.push({ key, from, to, slots })
  }
  return { columns: untangle(columns, routes), routes, skipped }
}

/**
 * The longest path to a name gives its column. A link that closes a cycle does
 * not count, and is drawn from right to left. Names that nobody depends on go last.
 */
function findColumns(ids: readonly string[], links: readonly Edge[]): Map<string, number> {
  const next = new Map<string, string[]>(ids.map((id) => [id, []]))
  const needed = new Set<string>()
  for (const { from, to } of links) {
    next.get(from)?.push(to)
    needed.add(to)
  }

  const open = new Set<string>()
  const finished = new Set<string>()
  const forward = new Map<string, string[]>(ids.map((id) => [id, []]))
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail: { id: string; todo: string[] }[] = []
  const enter = (id: string) => {
    open.add(id)
    trail.push({ id, todo: [...(next.get(id) ?? [])].reverse() })
  }
  for (const id of [...ids.filter((id) => !needed.has(id)), ...ids]) {
    if (!finished.has(id)) enter(id)
    for (let here = trail.at(-1); here; here = trail.at(-1)) {
      const to = here.todo.pop()
      if (to === undefined) {
        trail.pop()
        open.delete(here.id)
        finished.add(here.id)
      } else if (!open.has(to)) {
        forward.get(here.id)?.push(to)
        if (!finished.has(to)) enter(to)
      }
    }
  }

  const column = new Map<string, number>(ids.map((id) => [id, 0]))
  // Names finish after everything they lead to, so the reverse order is from start to end.
  for (const id of [...finished].reverse()) {
    for (const to of forward.get(id) ?? []) {
      column.set(to, Math.max(column.get(to) ?? 0, (column.get(id) ?? 0) + 1))
    }
  }
  const last = Math.max(0, ...column.values())
  for (const id of ids) if (next.get(id)?.length === 0) column.set(id, last)
  return column
}

const SWEEPS = 16

/** Barycentre method: every slot moves to the average height of its neighbours, back and forth. */
function untangle(columns: readonly Slot[][], routes: readonly Route[]): readonly Slot[][] {
  const left = new Map<Slot, Slot[]>()
  const right = new Map<Slot, Slot[]>()
  const segments: [Slot, Slot][][] = columns.map(() => [])
  const push = (map: Map<Slot, Slot[]>, key: Slot, value: Slot) => {
    const list = map.get(key)
    if (list) list.push(value)
    else map.set(key, [value])
  }
  for (const { slots } of routes) {
    slots.forEach((slot, i) => {
      const before = slots[i - 1]
      if (!before) return
      const [a, b] = before.column < slot.column ? [before, slot] : [slot, before]
      push(right, a, b)
      push(left, b, a)
      segments[a.column]?.push([a, b])
    })
  }

  const height = new Map<Slot, number>()
  const at = (slot: Slot) => height.get(slot) ?? 0
  const measure = (column: readonly Slot[]) => {
    column.forEach((slot, i) => {
      height.set(slot, (i + 0.5) / column.length)
    })
  }
  /**
   * Two links cross when their starts and their ends are in opposite order. Taken by start, each link
   * crosses the ones before it that end lower. A tree of sums counts those without comparing pairs.
   */
  const crossings = () => {
    let count = 0
    segments.forEach((between, i) => {
      const size = columns[i + 1]?.length ?? 0
      const placeOf = (slot: Slot) => Math.round(at(slot) * size + 0.5)
      const ends = new Uint32Array(size + 1)
      const sorted = [...between].sort(([a, b], [c, d]) => at(a) - at(c) || at(b) - at(d))
      sorted.forEach(([, end], before) => {
        let higher = 0
        for (let n = placeOf(end); n > 0; n -= n & -n) higher += ends[n] ?? 0
        count += before - higher
        for (let n = placeOf(end); n <= size; n += n & -n) ends[n] = (ends[n] ?? 0) + 1
      })
    })
    return count
  }

  let order = columns.map((column) => [...column])
  order.forEach(measure)
  let best = order
  let fewest = crossings()
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep++) {
    const back = sweep % 2 === 1
    const beside = back ? right : left
    order = order.map((column) => [...column])
    for (const column of back ? [...order].reverse() : order) {
      const want = new Map(
        column.map((slot) => {
          const near = beside.get(slot)
          return [slot, near ? near.reduce((sum, n) => sum + at(n), 0) / near.length : at(slot)]
        }),
      )
      column.sort((a, b) => (want.get(a) ?? 0) - (want.get(b) ?? 0))
      measure(column)
    }
    const count = crossings()
    if (count < fewest) {
      fewest = count
      best = order
    }
  }
  return best
}

/** Room for focus rings, sparks and the words under the names. */
const LEFT = 6
const RIGHT = 44
const TOP = 12
const BOTTOM = 26
/** Shortest space between two columns that still shows what a wire does. */
const GAP = 72
/** Height of a name in a tall column. Short columns spread out, up to `LOOSE`. */
const ROW = 60
const LOOSE = 104
const FULL = 330
/** Height of a passage, compared with a name. */
const PASSAGE = 0.55
/** Space between a name and its wires. */
const AWAY = 4
/** A link that runs backwards ends this much beside the middle, so it never covers one that runs forwards. */
const ASIDE = 8

const units = (column: readonly Slot[]) =>
  column.reduce((sum, { node }) => sum + (node === null ? PASSAGE : 1), 0)

/** Turns an arrangement into positions, for these name widths and this much space. */
export function place(
  { columns, routes }: Arrangement,
  widths: ReadonlyMap<string, number>,
  available: number,
): Placement {
  const widthOf = ({ node }: Slot) => (node === null ? 0 : (widths.get(node) ?? 0))
  const wide = columns.map((column) => Math.max(0, ...column.map(widthOf)))
  const used = wide.reduce((a, b) => a + b, LEFT + RIGHT)
  const gap = Math.max(GAP, (available - used) / Math.max(1, columns.length - 1))

  const tall = Math.max(1, ...columns.map(units))
  const inner = Math.round(tall * Math.max(ROW, Math.min(LOOSE, FULL / tall)))
  const spots = new Map<Slot, { left: number; right: number; y: number }>()
  const names = new Map<string, Point>()
  let x = LEFT
  let end = LEFT
  columns.forEach((column, i) => {
    const left = Math.round(x)
    const right = left + (wide[i] ?? 0)
    const row = Math.min(LOOSE, inner / Math.max(1, units(column)))
    let y = TOP + (inner - row * units(column)) / 2
    for (const slot of column) {
      const size = row * (slot.node === null ? PASSAGE : 1)
      const middle = Math.round(y + size / 2)
      spots.set(slot, { left, right, y: middle })
      if (slot.node !== null) names.set(slot.node, [left, middle])
      y += size
    }
    end = right
    x = right + gap
  })

  const paths = new Map<string, Point[]>()
  for (const { key, slots } of routes) {
    const backwards = (slots[0]?.column ?? 0) > (slots.at(-1)?.column ?? 0)
    const order = backwards ? [...slots].reverse() : slots
    const path: Point[] = []
    order.forEach((slot, i) => {
      const spot = spots.get(slot)
      if (!spot) return
      const { left, right } = spot
      let { y } = spot
      if (backwards && slot.node !== null) {
        // On the side of its passage, or it would cross the forward link.
        const beside = order[i === 0 ? 1 : i - 1]
        const passage = beside?.node === null ? spots.get(beside) : undefined
        y += passage && passage.y > y ? ASIDE : -ASIDE
      }
      const before = path.at(-1)
      if (before) path.push(...curve(before, [slot.node === null ? left : left - AWAY, y]))
      else path.push([left + widthOf(slot) + AWAY, y])
      // Level up to the edge of the column, because the next name in it may be wider.
      if (slot.node === null || !before) path.push([Math.max(right, path.at(-1)?.[0] ?? right), y])
    })
    paths.set(key, backwards ? path.reverse() : path)
  }
  return {
    width: Math.max(Math.round(available), end + RIGHT),
    height: columns.length > 0 ? TOP + inner + BOTTOM : 0,
    names,
    paths,
  }
}
