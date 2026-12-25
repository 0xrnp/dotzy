import type { Point } from '../engine/geometry'
import { curve } from '../engine/geometry'
import { bend, curveDown } from '../picture/geometry'
import type { LinkLook } from '../picture/marks'
import type { Plan, Sizes } from '../picture/stage'
import type { StepState } from '../steps'
import { type Arrangement, arrange, type Edge, type Slot } from '../wire-graph/layout'

export const jobKey = (id: string) => `job ${id}`
export const markKey = (id: string) => `mark ${id}`

/** Longest way from the start gives a job its column, so what can run at once stands together. */
export function arrangeJobs(ids: readonly string[], needs: readonly Edge[]): Arrangement {
  // The graph puts names that nobody needs last. Here each gets an end of its own behind it, which
  // keeps a lint job at the start, where it runs. The ends are taken out again.
  const needed = new Set(needs.map(({ from }) => from))
  const ends = new Map(
    [...new Set(ids)].filter((id) => !needed.has(id)).map((id) => [`\0${id}`, id]),
  )
  const { columns, routes, skipped } = arrange(
    [...ids, ...ends.keys()],
    [...needs, ...[...ends].map(([to, from]) => ({ from, to }))],
  )
  const jobs = routes.filter(({ to }) => !ends.has(to))
  const real = new Set<Slot>(jobs.flatMap(({ slots }) => slots))
  return {
    columns: columns
      .map((column) =>
        column.filter((slot) => (slot.node === null ? real.has(slot) : !ends.has(slot.node))),
      )
      .filter((column) => column.length > 0),
    routes: jobs,
    skipped,
  }
}

/** What one job handed to the next. `passed` is true when the whole run has. */
export function lookOf(from: StepState, to: StepState, passed: boolean): LinkLook {
  const strands = 3
  const ran = to === 'running' || to === 'done' || to === 'failed'
  if (from === 'failed' && !ran) return { signal: 'failed', strands }
  if (from === 'skipped' || to === 'skipped') return { signal: 'open', strands }
  if (to === 'running') return { signal: 'busy', strands }
  if (from !== 'done' && from !== 'failed') return { signal: 'idle', strands }
  // During a run only the work moves. When all of it has passed, all of it flows.
  return passed ? { signal: 'live', value: 1, strands } : { signal: 'done', strands }
}

const EDGE = 8
export const MARK = 18
/** From the mark to the box of the words, which has some room of its own. */
const BESIDE = 3
/** Middle of the first line of a job, from its top. Wires arrive here. */
const LINE = 14
/** Between a wire and what it joins. */
const AWAY = 5
/** Shortest space between two columns that still shows what a wire does. */
const GAP = 52
/** The time under a name can be longer than the name, so wires bend only after this much. */
const WORDS = 118
const ROW = 62
/** Between two jobs above each other. */
const APART = 10
/** Height of a passage, compared with a job. */
const PASSAGE = 0.55
/** On a narrow page: between two lanes, and between two stages, where wires change lanes. */
const LANE = 22
const TURN = 26
/** Most of the width that lanes may take. */
const LANES = 0.36
/** From the middle of a shared lane to the wires that come down before its marks, and behind them. */
const BESIDE_MARKS = 18
/** With more links than this, lanes are shared also where there is room for all of them. */
export const MOST_LINKS = 150
/** Where such a wire turns to a mark. */
const CORNER = 6

/** From left to right, or from top to bottom when that is too wide. */
export function placeJobs({ columns, routes }: Arrangement, sizes: Sizes, room: number): Plan {
  const widthOf = ({ node }: Slot) =>
    node === null ? 0 : MARK + BESIDE + sizes.node(jobKey(node)).width
  const wide = columns.map((column) => Math.max(MARK + BESIDE + WORDS, ...column.map(widthOf)))
  const used = wide.reduce((a, b) => a + b, 2 * EDGE)
  const gaps = Math.max(1, columns.length - 1)
  if (columns.length > 1 && used + GAP * gaps > room)
    return placeDown({ columns, routes }, sizes, room)

  const gap = (room - used) / gaps
  const units = (column: readonly Slot[]) =>
    column.reduce((sum, { node }) => sum + (node === null ? PASSAGE : 1), 0)
  const tallest = Math.max(
    0,
    ...columns.flat().map(({ node }) => (node === null ? 0 : sizes.node(jobKey(node)).height)),
  )
  const row = Math.max(ROW, tallest + APART)
  const inner = row * Math.max(0, ...columns.map(units))

  const nodes = new Map<string, Point>()
  const spots = new Map<Slot, { start: number; left: number; right: number; y: number }>()
  let left = EDGE
  columns.forEach((column, i) => {
    const right = left + (wide[i] ?? 0)
    let top = (inner - row * units(column)) / 2
    for (const slot of column) {
      const size = row * (slot.node === null ? PASSAGE : 1)
      const y = Math.round(slot.node === null ? top + size / 2 : top + (row - tallest) / 2 + LINE)
      spots.set(slot, { start: left + widthOf(slot), left, right, y })
      if (slot.node !== null) {
        const { width, height } = sizes.node(jobKey(slot.node))
        nodes.set(markKey(slot.node), [left + MARK / 2, y])
        nodes.set(jobKey(slot.node), [left + MARK + BESIDE + width / 2, y - LINE + height / 2])
      }
      top += size
    }
    left = right + gap
  })

  const paths = trace(routes, (slot, before) => {
    const spot = spots.get(slot)
    if (!spot) return []
    const { start, left, right, y } = spot
    if (!before)
      return [
        [start + AWAY, y],
        [Math.max(right, start + AWAY), y],
      ]
    if (slot.node !== null) return curve(before, [left - AWAY, y])
    // Level through the column, because the names in it may be wider.
    return [...curve(before, [left, y]), [right, y]]
  })
  return { width: Math.max(room, 2 * EDGE), height: inner, nodes, paths }
}

interface Lane {
  /** Its middle, in lanes from the left. */
  at: number
  /** More than one job stands in it, so wires pass beside the marks. */
  shared: boolean
  /** The highest and the lowest of what stands or passes in it. */
  highest: Slot
  lowest: Slot
}

/**
 * Jobs that need the same and are needed by the same, such as the parts of a test run, can stand in
 * one lane that is two wide. Nothing is lost: their wires come from one place and go to one place.
 */
function shareLanes({ columns, routes }: Pick<Arrangement, 'columns' | 'routes'>, most: number) {
  const lanes = new Map<Slot, Lane>()
  const alone = (column: readonly Slot[]) =>
    column.forEach((slot, at) => {
      lanes.set(slot, { at, shared: false, highest: slot, lowest: slot })
    })
  let last = 0
  const crowded = columns.filter((column) => {
    if (column.length - 1 > most || routes.length > MOST_LINKS) return true
    alone(column)
    last = Math.max(last, column.length - 1)
    return false
  })
  if (crowded.length === 0) return { lanes, last }

  const joined = new Map<string, { needs: string[]; neededBy: string[] }>()
  const joinedTo = (id: string) => {
    const known = joined.get(id) ?? { needs: [], neededBy: [] }
    joined.set(id, known)
    return known
  }
  for (const { from, to } of routes) {
    joinedTo(from).neededBy.push(to)
    joinedTo(to).needs.push(from)
  }
  const kinds = new Map<string, string>()
  const kindOf = (id: string) => {
    const { needs, neededBy } = joinedTo(id)
    const kind = kinds.get(id) ?? JSON.stringify([needs.toSorted(), neededBy.toSorted()])
    kinds.set(id, kind)
    return kind
  }
  const passing = new Map<Slot, string>()
  for (const { from, to, slots } of routes)
    for (const slot of slots)
      if (slot.node === null) passing.set(slot, JSON.stringify([kindOf(from), kindOf(to)]))

  for (const column of crowded) {
    const groups = new Map<string, Slot[]>()
    for (const slot of column) {
      const kind = slot.node === null ? `passing ${passing.get(slot)}` : kindOf(slot.node)
      groups.set(kind, [...(groups.get(kind) ?? []), slot])
    }
    let next = 0
    for (const group of groups.values()) {
      const [highest, lowest] = [group[0], group.at(-1)]
      if (!highest || !lowest) continue
      const shared = group.length > 1 && highest.node !== null
      const lane = { at: next + (shared ? 0.5 : 0), shared, highest, lowest }
      for (const slot of group) lanes.set(slot, lane)
      next += shared ? 2 : 1
    }
    last = Math.max(last, next - 1)
  }
  return { lanes, last }
}

/**
 * Between two shared lanes everything runs through the same place. The wires to the highest job and
 * from the lowest one cover all of it, so 20 jobs that need 20 others take 39 wires and not 400.
 */
function withoutCovered(routes: Arrangement['routes'], lanes: ReadonlyMap<Slot, Lane>) {
  const isEnd = (slot: Slot | undefined, end: 'highest' | 'lowest') =>
    slot !== undefined && lanes.get(slot)?.[end] === slot
  return routes.filter(({ slots }) => isEnd(slots[0], 'lowest') || isEnd(slots.at(-1), 'highest'))
}

/** Every job has a line of its own. Beside the names, wires run down in lanes and meet no other job. */
function placeDown(
  { columns, routes }: Pick<Arrangement, 'columns' | 'routes'>,
  sizes: Sizes,
  room: number,
): Plan {
  const { lanes, last } = shareLanes({ columns, routes }, (room * LANES) / LANE)
  const lane = Math.min(LANE, (room * LANES) / Math.max(1, last))
  const words = EDGE + MARK + last * lane + BESIDE

  const nodes = new Map<string, Point>()
  const spots = new Map<Slot, { x: number; top: number; bottom: number; y: number; by: number }>()
  let top = 0
  let widest = 0
  for (const column of columns) {
    const lines = new Map<Slot, number>()
    const xOf = (slot: Slot) => EDGE + MARK / 2 + (lanes.get(slot)?.at ?? 0) * lane
    let y = top
    for (const slot of column) {
      if (slot.node === null) continue
      const { width, height } = sizes.node(jobKey(slot.node))
      nodes.set(markKey(slot.node), [xOf(slot), y + LINE])
      nodes.set(jobKey(slot.node), [words + width / 2, y + height / 2])
      lines.set(slot, y + LINE)
      y += height + APART
      widest = Math.max(widest, width)
    }
    for (const slot of column) {
      const by = lanes.get(slot)?.shared ? BESIDE_MARKS : 0
      spots.set(slot, { x: xOf(slot), top, bottom: y, y: lines.get(slot) ?? y, by })
    }
    top = y + TURN
  }

  const paths = trace(withoutCovered(routes, lanes), (slot, before) => {
    const spot = spots.get(slot)
    if (!spot) return []
    const { x, top, bottom, y, by } = spot
    if (by > 0 && !before) {
      const out = x + by
      return [...bend([x + MARK / 2 + AWAY, y], [out, y], [out, y + CORNER], 4), [out, bottom]]
    }
    if (by > 0 && before) {
      const into = x - by
      const end = x - MARK / 2 - AWAY
      const down = curveDown(before, [into, Math.min(top, y - CORNER)])
      return [...down, ...bend([into, y - CORNER], [into, y], [end, y], 4)]
    }
    const from = y + MARK / 2 + AWAY
    if (!before)
      return [
        [x, from],
        [x, Math.max(bottom, from)],
      ]
    const end = slot.node === null ? bottom : y - MARK / 2 - AWAY
    return [...curveDown(before, [x, Math.min(top, end)]), [x, end]]
  })
  return {
    width: Math.max(room, words + widest + EDGE),
    height: Math.max(0, top - TURN),
    nodes,
    paths,
  }
}

/** One line for every route, piece by piece. `add` goes on from the last point. */
function trace(
  routes: Arrangement['routes'],
  add: (slot: Slot, before: Point | undefined) => readonly Point[],
): Map<string, readonly Point[]> {
  return new Map(
    routes.map(({ key, slots }) => {
      // Needs that go in a circle can never run, but a wrong list must still be drawn.
      const back = (slots[0]?.column ?? 0) > (slots.at(-1)?.column ?? 0)
      const path: Point[] = []
      for (const slot of back ? slots.toReversed() : slots) path.push(...add(slot, path.at(-1)))
      return [key, back ? path.reverse() : path]
    }),
  )
}
