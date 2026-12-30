import { largest, type Point } from '../engine/geometry'
import type { Size } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { clockwise } from './ring'

export interface RingName {
  id: string
  /** Degrees, clockwise from the top. */
  at: number
}

export interface RingShape {
  /** Every server place and every key of any step, so that nothing moves when a server goes. */
  servers: readonly RingName[]
  keys: readonly RingName[]
  /** Places of servers that stand on the ring now. */
  standing: readonly RingName[]
  /** From a key to the place that serves it. */
  wires: readonly { key: string; from: string; to: string }[]
  /** Keys to name first when there is no room for all of them. */
  first: readonly string[]
}

export const markKey = (id: string) => `mark ${id}`
export const nameKey = (id: string) => `name ${id}`
/** The piece of the ring that ends at a place. */
export const arcKey = (id: string) => `arc ${id}`

const EDGE = 4
/** Between the ring and a name. */
const GAP = 13
/** Between two names, beside and above each other. */
const APART = { x: 9, y: 2 }
const RADIUS = { least: 78, most: 170, step: 4 }
/** Half of the mark of a server. */
const HALF = 7
/** How far along the ring a name may stand from its place, in pixels. */
const SHIFT = 24
/** How long a way takes to get from the ring to its own circle, and back. */
const RAMP = 34
const ROUNDS = 40
/** The ring gets this small to leave room for names, when some of them have to give way. */
const NARROW = 96

const spot = (at: number, radius: number): Point => {
  const angle = (at * Math.PI) / 180
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius]
}
const degrees = (length: number, radius: number) => ((length / radius) * 180) / Math.PI

/** The middle of a name that just does not touch the ring, seen from the middle of the ring. */
function beside(at: number, { width, height }: Size, radius: number): Point {
  const [dx, dy] = spot(at, 1)
  const away = (t: number) =>
    Math.hypot(
      Math.max(0, Math.abs(dx * t) - width / 2),
      Math.max(0, Math.abs(dy * t) - height / 2),
    )
  let [near, far] = [radius, radius + GAP + Math.hypot(width, height) / 2]
  for (let i = 0; i < 12; i++) {
    const middle = (near + far) / 2
    if (away(middle) < radius + GAP) near = middle
    else far = middle
  }
  return [dx * far, dy * far]
}

interface Name extends RingName {
  size: Size
}

interface Placed {
  size: Size
  at: Point
}

const touches = (a: Placed, b: Placed) =>
  Math.abs(a.at[0] - b.at[0]) < (a.size.width + b.size.width) / 2 + APART.x &&
  Math.abs(a.at[1] - b.at[1]) < (a.size.height + b.size.height) / 2 + APART.y

/**
 * Names around a ring of this size, or nothing when two of them would touch. Neighbours make room
 * for each other, but a name stays close to its place.
 */
function around(names: readonly Name[], radius: number): Map<string, Placed> | undefined {
  const sorted = names.toSorted((a, b) => a.at - b.at)
  const outside =
    2 *
    Math.PI *
    (radius +
      GAP +
      largest(
        names.map(({ size }) => size.width),
        0,
      ))
  // Saves the search where there can be no room.
  if (names.reduce((sum, { size }) => sum + size.height + APART.y, 0) > outside) return undefined
  const shifts = sorted.map(() => 0)
  const most = degrees(SHIFT, radius)
  const placeOf = ({ at, size }: Name, i: number) => ({
    size,
    at: beside(at + (shifts[i] ?? 0), size, radius),
  })
  const places = sorted.map(placeOf)
  const push = (i: number, by: number) => {
    const name = sorted[i]
    if (!name) return
    shifts[i] = Math.min(most, Math.max(-most, (shifts[i] ?? 0) + by))
    places[i] = placeOf(name, i)
  }
  for (let round = 0; round < ROUNDS; round++) {
    let clear = true
    for (let i = 0; i < sorted.length; i++) {
      const next = (i + 1) % sorted.length
      const [a, b] = [places[i], places[next]]
      if (next === i || !a || !b || !touches(a, b)) continue
      clear = false
      push(i, -degrees(2, radius))
      push(next, degrees(2, radius))
    }
    if (clear) break
  }
  if (places.some((a, i) => places.some((b, j) => j > i && touches(a, b)))) return undefined
  return new Map(sorted.flatMap(({ id }, i) => (places[i] ? [[id, places[i]] as const] : [])))
}

/** From 0 to 1, slow at both ends. */
const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * The way from a key to its server. It runs clockwise beside the ring, further inside the longer it
 * is, so the ways to one server lie in each other and do not cross.
 */
function way(from: number, to: number, radius: number): Point[] {
  const turn = clockwise(from, to)
  const edge = radius - HALF - 2
  // It ends before the middle of the mark, so that its arrow comes from the right side.
  const long = Math.max(turn - degrees(HALF, radius), degrees(4, radius))
  const deep = Math.min(6 + long / 6, 9) + 0.5 * radius * (long / 360)
  const ramp = Math.min(long / 2, degrees(RAMP, radius))
  const steps = Math.max(12, Math.ceil(long / 3))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const at = (long * i) / steps
    return spot(from + at, edge - deep * smooth(Math.min(1, at / ramp, (long - at) / ramp)))
  })
}

/** A piece of the ring itself. */
function arc(from: number, to: number, radius: number): Point[] {
  const turn = clockwise(from, to) || 360
  const steps = Math.max(2, Math.ceil(turn / 3))
  return Array.from({ length: steps + 1 }, (_, i) => spot(from + (turn * i) / steps, radius))
}

export interface RingPlan extends Plan {
  /** Ids of the servers' places and keys whose names have room. */
  named: ReadonlySet<string>
}

/**
 * The ring as large as its names allow, and never larger than its box. When they do not all fit,
 * the names of keys give way, and those a step is about come back where they can. When there are
 * very many servers, some of their places have no name either.
 */
export function arrangeRing(shape: RingShape, sizes: Sizes, room: number): RingPlan {
  const nameOf = ({ id, at }: RingName): Name => ({ id, at, size: sizes.node(nameKey(id)) })
  const servers = shape.servers.map(nameOf)
  const keys = shape.keys.map(nameOf)
  const half = room / 2 - EDGE
  const inside = ({ at, size }: Placed) => Math.abs(at[0]) + size.width / 2 <= half
  const most = Math.max(RADIUS.least, Math.min(RADIUS.most, half - HALF))

  const find = (names: readonly Name[], largest: number) => {
    for (let radius = largest; radius >= RADIUS.least; radius -= RADIUS.step) {
      const places = around(names, radius)
      // In a smaller ring they would stand even closer.
      if (!places) return undefined
      if ([...places.values()].every(inside)) return { radius, places }
    }
    return undefined
  }
  let found = find([...servers, ...keys], most)
  if (!found) {
    const widest = largest(
      [...servers, ...keys].map(({ size }) => size.width),
      0,
    )
    const radius = Math.min(most, Math.max(NARROW, half - GAP - widest))
    found = find(servers, radius) ?? { radius, places: new Map<string, Placed>() }
    const { places } = found
    const standing = new Set(shape.standing.map(({ id }) => id))
    // What is not there now can not be seen, so it takes no room from the others.
    for (const id of [...places.keys()]) if (!standing.has(id)) places.delete(id)
    // The order gives every server one name before any gets a second.
    for (const name of servers)
      if (standing.has(name.id) && !places.has(name.id)) addName(places, name, found.radius, inside)
    const wanted = new Set(shape.first)
    for (const name of keys) if (wanted.has(name.id)) addName(places, name, found.radius, inside)
  }

  const { radius, places } = found
  const reach = (axis: 0 | 1, size: (one: Size) => number) =>
    largest(
      [...places.values()].map(({ at, size: one }) => Math.abs(at[axis]) + size(one) / 2),
      radius + HALF,
    ) + EDGE
  const wide = Math.max(
    room / 2,
    reach(0, ({ width }) => width),
  )
  // Servers alone decide the height, or it would change with the keys that a step is about.
  const high =
    places.size === servers.length + keys.length
      ? reach(1, ({ height }) => height)
      : radius +
        GAP +
        largest(
          [...servers, ...keys].map(({ size }) => size.height),
          0,
        ) +
        EDGE
  const shift = ([x, y]: Point): Point => [x + wide, y + high]

  const nodes = new Map<string, Point>()
  const angles = new Map<string, number>()
  for (const { id, at } of [...shape.servers, ...shape.keys]) {
    angles.set(id, at)
    nodes.set(markKey(id), shift(spot(at, radius)))
    nodes.set(nameKey(id), shift(places.get(id)?.at ?? spot(at, radius)))
  }
  const paths = new Map<string, readonly Point[]>()
  const standing = shape.standing.toSorted((a, b) => a.at - b.at)
  standing.forEach(({ id, at }, i) => {
    paths.set(arcKey(id), arc(standing.at(i - 1)?.at ?? at, at, radius).map(shift))
  })
  for (const { key, from, to } of shape.wires)
    paths.set(key, way(angles.get(from) ?? 0, angles.get(to) ?? 0, radius).map(shift))
  return { width: 2 * wide, height: 2 * high, nodes, paths, named: new Set(places.keys()) }
}

function addName(
  places: Map<string, Placed>,
  { id, at, size }: Name,
  radius: number,
  fits: (one: Placed) => boolean,
): void {
  const one = { size, at: beside(at, size, radius) }
  if (fits(one) && ![...places.values()].some((other) => touches(one, other))) places.set(id, one)
}
