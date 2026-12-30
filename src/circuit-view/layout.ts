import { curve, largest, type Point, smallest } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { arrange, type Edge, linkKey, type Slot } from '../wire-graph/layout'

/** One wire into a gate. Two of them can come from the same place. */
export interface CircuitLink extends Edge {
  key: string
}

/**
 * How a wire finds its way.
 *
 * - `ahead`: from column to column
 * - `partner`: between two gates that read each other, so they stand together and the wires cross
 * - `self`: around its own gate
 * - `back`: to an earlier column, outside of everything
 */
interface Way {
  link: CircuitLink
  kind: 'ahead' | 'partner' | 'self' | 'back'
  /** Only for `ahead`: its two ends and the passages between them. */
  slots: readonly Slot[]
}

export interface CircuitArrangement {
  columns: readonly (readonly Slot[])[]
  ways: readonly Way[]
  partners: ReadonlyMap<string, string>
}

/** Every gate that reads this one and is read by it stands beside it. Each has at most one partner. */
function findPartners(links: readonly CircuitLink[]): Map<string, string> {
  const known = new Set(links.map(linkKey))
  const partners = new Map<string, string>()
  for (const { from, to } of links) {
    if (from === to || partners.has(from) || partners.has(to)) continue
    if (!known.has(linkKey({ from: to, to: from }))) continue
    partners.set(from, to)
    partners.set(to, from)
  }
  return partners
}

/** The longest way from an input gives the column. Partners get the same one. */
function findDepths(
  ids: readonly string[],
  links: readonly CircuitLink[],
  partners: ReadonlyMap<string, string>,
) {
  const groups = new Map<string, string>()
  for (const id of ids) groups.set(id, groups.get(partners.get(id) ?? id) ?? id)
  const groupOf = (id: string) => groups.get(id) ?? id
  const next = new Map<string, Set<string>>(ids.map((id) => [groupOf(id), new Set()]))
  for (const { from, to } of links)
    if (groupOf(from) !== groupOf(to)) next.get(groupOf(from))?.add(groupOf(to))

  const back = new Set<string>()
  const open = new Set<string>()
  const finished = new Set<string>()
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail: { id: string; todo: string[] }[] = []
  const enter = (id: string) => {
    open.add(id)
    trail.push({ id, todo: [...(next.get(id) ?? [])].reverse() })
  }
  for (const id of next.keys()) {
    if (!finished.has(id)) enter(id)
    for (let here = trail.at(-1); here; here = trail.at(-1)) {
      const to = here.todo.pop()
      if (to === undefined) {
        trail.pop()
        open.delete(here.id)
        finished.add(here.id)
      } else if (open.has(to)) back.add(linkKey({ from: here.id, to }))
      else if (!finished.has(to)) enter(to)
    }
  }
  const depths = new Map<string, number>()
  // Names finish after everything they lead to, so the reverse order is from start to end.
  for (const from of [...finished].reverse())
    for (const to of next.get(from) ?? [])
      if (!back.has(linkKey({ from, to })))
        depths.set(to, Math.max(depths.get(to) ?? 0, (depths.get(from) ?? 0) + 1))
  return {
    depthOf: (id: string) => depths.get(groupOf(id)) ?? 0,
    kindOf: ({ from, to }: Edge): Way['kind'] => {
      if (from === to) return 'self'
      if (groupOf(from) === groupOf(to)) return 'partner'
      return back.has(linkKey({ from: groupOf(from), to: groupOf(to) })) ? 'back' : 'ahead'
    },
  }
}

/** Decides columns, order and passages. Depends only on which parts and wires exist. */
export function arrangeCircuit(
  parts: readonly string[],
  outputs: readonly string[],
  links: readonly CircuitLink[],
): CircuitArrangement {
  const ids = [...parts, ...outputs]
  const partners = findPartners(links)
  const { depthOf, kindOf } = findDepths(ids, links, partners)
  const ahead = [
    ...new Map(
      links.filter((link) => kindOf(link) === 'ahead').map((link) => [linkKey(link), link]),
    ).values(),
  ]

  // The graph knows only the longest way, so helpers push a gate to the column of its partner. It
  // also puts what nobody reads last, which is right for outputs only. All helpers go out again.
  const helpers = new Set<string>()
  const pushes: Edge[] = []
  const helper = (name: string) => {
    helpers.add(name)
    return name
  }
  const natural = new Map<string, number>()
  for (const { from, to } of ahead)
    natural.set(to, Math.max(natural.get(to) ?? 0, depthOf(from) + 1))
  const read = new Set(ahead.map(({ from }) => from))
  for (const id of ids) {
    if (depthOf(id) > (natural.get(id) ?? 0))
      for (let i = 0; i < depthOf(id); i++)
        pushes.push({
          from: helper(`before ${i} ${id}`),
          to: i + 1 < depthOf(id) ? helper(`before ${i + 1} ${id}`) : id,
        })
  }
  for (const id of parts) if (!read.has(id)) pushes.push({ from: id, to: helper(`after ${id}`) })

  const { columns, routes } = arrange([...ids, ...helpers], [...ahead, ...pushes])
  const real = routes.filter(({ from, to }) => !helpers.has(from) && !helpers.has(to))
  const passages = new Set(real.flatMap(({ slots }) => slots))
  const slotsOf = new Map(real.map(({ key, slots }) => [key, slots]))
  return {
    columns: columns
      .map((column) => {
        const kept = column.filter((slot) =>
          slot.node === null ? passages.has(slot) : !helpers.has(slot.node),
        )
        const placed = new Set<Slot>()
        return kept.flatMap((slot) => {
          if (placed.has(slot)) return []
          const other = slot.node === null ? undefined : partners.get(slot.node)
          const partner = other === undefined ? undefined : kept.find(({ node }) => node === other)
          if (partner) placed.add(partner)
          return partner ? [slot, partner] : [slot]
        })
      })
      .filter((column) => column.length > 0),
    ways: links.map((link) => ({
      link,
      kind: kindOf(link),
      slots: slotsOf.get(linkKey(link)) ?? [],
    })),
    partners,
  }
}

const EDGE = 10
/** Between a wire and what it joins. */
const AWAY = 5
/** Shortest and longest space between two columns. */
const GAP = 50
const LOOSE = 110
/** Between two parts in a column, and between partners, whose wires cross there. */
const APART = 30
const PARTNERS = 54
/** What a wire that passes a column takes. */
const PASSAGE = 30
/** Between the wires into one gate. */
export const PIN = 14
/** How far a wire goes past a gate before it turns back. */
const TURN = 19
/** Between two wires that go back outside of everything. */
const LANE = 14
const CORNER = 9

/** From left to right, or from top to bottom when that is too wide and this is not. */
export function placeCircuit(arrangement: CircuitArrangement, sizes: Sizes, room: number): Plan {
  const level = draw(arrangement, sizes, room, false)
  if (level.width <= room) return level
  const upright = draw(arrangement, sizes, room, true)
  return upright.width <= room ? upright : level
}

interface Spot {
  /** Of the part itself. */
  start: number
  end: number
  /** Of its column. */
  left: number
  right: number
  y: number
  wide: number
}

/** Thinks from left to right. `upright` turns all of it in the end. */
function draw(
  { columns, ways, partners }: CircuitArrangement,
  sizes: Sizes,
  room: number,
  upright: boolean,
): Plan {
  const sizeOf = ({ node }: Slot) => {
    if (node === null) return { long: 0, wide: PASSAGE }
    const { width, height } = sizes.node(node)
    return upright ? { long: height, wide: width } : { long: width, wide: height }
  }
  const longs = columns.map((column) => largest(column.map((slot) => sizeOf(slot).long)))
  const used = longs.reduce((a, b) => a + b, 2 * EDGE)
  const wanted = upright ? GAP : (room - used) / Math.max(1, columns.length - 1)
  const gap = Math.min(LOOSE, Math.max(GAP, wanted))

  const spots = new Map<Slot, Spot>()
  const spotOf = new Map<string, Spot>()
  let left = EDGE
  columns.forEach((column, i) => {
    const right = left + (longs[i] ?? 0)
    let y = 0
    const middles = column.map((slot, at) => {
      const { wide } = sizeOf(slot)
      const before = column[at - 1]
      const paired = before?.node && partners.get(before.node) === slot.node
      if (before) y += paired ? PARTNERS : before.node === null || slot.node === null ? 0 : APART
      y += wide
      return y - wide / 2
    })
    column.forEach((slot, at) => {
      const { long, wide } = sizeOf(slot)
      const spot = {
        start: left,
        end: left + long,
        left,
        right,
        y: (middles[at] ?? 0) - y / 2,
        wide,
      }
      spots.set(slot, spot)
      if (slot.node !== null) spotOf.set(slot.node, spot)
    })
    left = right + gap
  })
  const all = [...spots.values()]
  let top = smallest([0, ...all.map(({ y, wide }) => y - wide / 2)])
  let bottom = largest([0, ...all.map(({ y, wide }) => y + wide / 2)])

  // Wires that go back run above or below everything, the short ones inside.
  const backs = ways
    .filter(({ kind }) => kind === 'back')
    .flatMap(({ link }) => {
      const [from, to] = [spotOf.get(link.from), spotOf.get(link.to)]
      return from && to ? [{ key: link.key, from, to, above: from.y + to.y <= 0 }] : []
    })
    .sort((a, b) => a.from.right - a.to.left - (b.from.right - b.to.left))
  const lanes = new Map(
    backs.map(({ key, above }, i) => {
      if (above) top -= LANE
      else bottom += LANE
      return [key, { y: above ? top : bottom, above, turn: TURN + 6 * (i % 3) }]
    }),
  )

  // The wires into a gate arrive in the order in which they come from above.
  const arrivals = new Map<string, { key: string; from: number }[]>()
  for (const { link, kind, slots } of ways) {
    const last = slots.at(-2)
    const from = {
      ahead: (last && spots.get(last)?.y) ?? 0,
      partner: spotOf.get(link.from)?.y ?? 0,
      self: Number.NEGATIVE_INFINITY,
      back: lanes.get(link.key)?.above ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    }[kind]
    arrivals.set(link.to, [...(arrivals.get(link.to) ?? []), { key: link.key, from }])
  }
  const pins = new Map<string, number>()
  for (const [id, some] of arrivals) {
    const { y = 0, wide = 0 } = spotOf.get(id) ?? {}
    const step = Math.min(PIN, (wide - 10) / Math.max(1, some.length - 1))
    some
      .toSorted((a, b) => (a.from === b.from ? 0 : a.from - b.from))
      .forEach(({ key }, i) => {
        pins.set(key, y + (i - (some.length - 1) / 2) * step)
      })
  }

  const pathOf = ({ link, kind, slots }: Way): readonly Point[] => {
    const [from, to] = [spotOf.get(link.from), spotOf.get(link.to)]
    if (!from || !to) return []
    const pin = pins.get(link.key) ?? to.y
    const [first, last]: [Point, Point] = [
      [from.end + AWAY, from.y],
      [to.start - AWAY, pin],
    ]
    if (kind === 'ahead') {
      const path: Point[] = [first, [Math.max(from.right, first[0]), from.y]]
      for (const slot of slots.slice(1, -1)) {
        const spot = spots.get(slot)
        if (!spot) continue
        path.push(...curve(path.at(-1) ?? first, [spot.left, spot.y]), [spot.right, spot.y])
      }
      return [...path, ...curve(path.at(-1) ?? first, last)]
    }
    const lane = lanes.get(link.key)
    const turn = lane?.turn ?? TURN
    const [out, into] = [from.right + turn, to.left - turn]
    // Where it leaves the side of the first gate, and where it meets that of the second one.
    let [a, b] = [lane?.y ?? 0, lane?.y ?? 0]
    if (kind === 'self') a = b = from.y - from.wide / 2 - TURN / 2
    if (kind === 'partner') {
      const side = Math.sign(to.y - from.y)
      a = from.y + side * (from.wide / 2 + 8)
      b = to.y - side * (to.wide / 2 + 8)
    }
    return soften([first, [out, from.y], [out, a], [into, b], [into, pin], last])
  }
  const paths = new Map(ways.map((way) => [way.link.key, pathOf(way)]))

  // A wire that goes back turns around outside of the first or the last column.
  const reach = all.flatMap(({ start, end }) => [start, end])
  for (const path of paths.values()) for (const [x] of path) reach.push(x)
  const begin = reach.length > 0 ? smallest(reach) : 0
  const long = largest(reach, begin) - begin + 2 * EDGE
  const wide = bottom - top + 2 * EDGE
  const width = upright ? wide : long
  const spare = Math.max(0, room - width) / 2
  const turn = ([x, y]: Point): Point => {
    const down = y - top + EDGE
    const along = x - begin + EDGE
    return upright ? [down + spare, along] : [along + spare, down]
  }
  return {
    width: Math.max(room, width),
    height: upright ? long : wide,
    nodes: new Map(
      [...spotOf].map(([id, { start, end, y }]) => [id, turn([(start + end) / 2, y])]),
    ),
    paths: new Map([...paths].map(([key, path]) => [key, path.map(turn)])),
  }
}

/** Straight lines with round corners. */
function soften(points: readonly Point[]): Point[] {
  return points.flatMap((point, i): Point[] => {
    const [before, after] = [points[i - 1], points[i + 1]]
    if (!before || !after) return [point]
    const towards = ([x, y]: Point): Point => {
      const far = Math.hypot(x - point[0], y - point[1]) || 1
      const share = Math.min(CORNER, far / 2) / far
      return [point[0] + (x - point[0]) * share, point[1] + (y - point[1]) * share]
    }
    return bend(towards(before), point, towards(after), 5)
  })
}
