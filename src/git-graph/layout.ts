import type { Point } from '../engine/geometry'
import { curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { linkKey } from '../wire-graph/layout'

/** What the layout needs to know about a commit. */
export interface Knot {
  id: string
  parents: readonly string[]
  refs?: readonly string[] | undefined
  /** Milliseconds since 1970, or NaN. */
  time?: number | undefined
}

export interface GraphRow {
  readonly id: string
  /** Place in the list that was given. */
  readonly index: number
  readonly lane: number
  /** The branch it is on, when a name is known. */
  readonly branch: string | undefined
  /** The rest of its parents, which it merges. */
  readonly merged: readonly string[]
}

export interface GraphLink {
  readonly key: string
  /** Rows. `to` is null when the parent is not drawn. */
  readonly from: number
  readonly to: number | null
  readonly parent: string
  /** Leads to the first parent, so it is the line that the commit goes on with. */
  readonly first: boolean
  /** The lane it runs in between the two commits. */
  readonly lane: number
  /** Ends in the lane of another wire that leads to the same commit, or in nothing. */
  readonly short: boolean
}

export interface GraphLayout {
  /** Newest first. */
  readonly rows: readonly GraphRow[]
  readonly links: readonly GraphLink[]
  readonly lanes: number
  /** How many older commits are not drawn. */
  readonly left: number
  /** What is wrong with the list, in words for a developer. */
  readonly problems: readonly string[]
}

const isTag = (ref: string) => ref.startsWith('tag: ')

/** The commits by id, without what is there twice and without parents that go in a circle. */
function read(knots: readonly Knot[]) {
  const problems: string[] = []
  const known = new Map<string, { knot: Knot; index: number; parents: string[] }>()
  knots.forEach((knot, index) => {
    if (known.has(knot.id)) problems.push(`commit "${knot.id}" is listed more than once`)
    else known.set(knot.id, { knot, index, parents: [...new Set(knot.parents)] })
  })
  // Parents after their children, in one walk that does not call itself: a history can be long.
  const seen = new Map<string, 'open' | 'done'>()
  const oldestFirst: string[] = []
  for (const start of known.keys()) {
    if (seen.has(start)) continue
    seen.set(start, 'open')
    const way = [{ id: start, next: 0 }]
    for (let at = way.at(-1); at; at = way.at(-1)) {
      const parents = known.get(at.id)?.parents ?? []
      const parent = parents[at.next]
      if (parent === undefined) {
        seen.set(at.id, 'done')
        oldestFirst.push(at.id)
        way.pop()
      } else if (seen.get(parent) === 'open') {
        problems.push(`commit "${parent}" comes after itself, so its link to "${at.id}" is ignored`)
        parents.splice(at.next, 1)
      } else {
        at.next++
        if (known.has(parent) && !seen.has(parent)) {
          seen.set(parent, 'open')
          way.push({ id: parent, next: 0 })
        }
      }
    }
  }
  return { known, oldestFirst, problems }
}

/** Newest first. A list that is in order already, as from `git log`, stays as it is. */
function sort({ known, oldestFirst }: ReturnType<typeof read>): string[] {
  let [down, up] = [0, 0]
  for (const { index, parents } of known.values())
    for (const parent of parents) {
      const other = known.get(parent)?.index
      if (other === undefined) continue
      if (other > index) down++
      else up++
    }
  const timed = [...known.values()].every(({ knot }) => Number.isFinite(knot.time))
  const age = (id: string) => {
    const one = known.get(id)
    if (!one) return 0
    if (up > 0 && down > 0 && timed) return -(one.knot.time ?? 0)
    return up > down ? -one.index : one.index
  }
  // Nothing is older than its parents, whatever a clock said.
  const ages = new Map<string, number>()
  const depths = new Map<string, number>()
  oldestFirst.forEach((id, depth) => {
    let own = age(id)
    for (const parent of known.get(id)?.parents ?? []) own = Math.min(own, ages.get(parent) ?? own)
    ages.set(id, own)
    depths.set(id, depth)
  })
  const get = (from: ReadonlyMap<string, number>, id: string) => from.get(id) ?? 0
  return oldestFirst.toSorted(
    (a, b) => get(ages, a) - get(ages, b) || get(depths, b) - get(depths, a),
  )
}

interface Lane {
  /** The commit that it leads to. */
  awaits: string
  branch: string | undefined
  /** For a wire that ends in nothing: the last row beside which its place is taken. */
  until?: number
  /** The place in `links` of a wire to a commit that is not in the list. It gives way to others. */
  loose?: number
}

/**
 * Every commit takes the first lane that leads to it, or else the first free one. A lane is taken
 * until its commit comes, so it never changes its column.
 */
export function arrangeCommits(
  knots: readonly Knot[],
  limit = Number.POSITIVE_INFINITY,
): GraphLayout {
  const history = read(knots)
  const { known, problems } = history
  const all = sort(history)
  const most = Number.isNaN(limit) ? all.length : Math.max(0, Math.floor(limit))
  const shown = all.slice(0, most)
  const rowOf = new Map(shown.map((id, row) => [id, row]))

  const open: (Lane | undefined)[] = []
  const take = (lane: Lane) => {
    const free = open.indexOf(undefined)
    const at = free < 0 ? open.length : free
    open[at] = lane
    return at
  }
  /** In a log of one file most parents are missing, and a lane for each would fill the page. */
  const begin = (lane: Lane) => {
    const at = open.findIndex((other) => other?.loose !== undefined)
    const link = links[open[at]?.loose ?? -1]
    if (!link) return take(lane)
    links[links.indexOf(link)] = { ...link, short: true }
    open[at] = lane
    return at
  }
  let lanes = 0
  const rows: GraphRow[] = []
  const links: GraphLink[] = []
  shown.forEach((id, row) => {
    const one = known.get(id)
    if (!one) return
    const { knot, index, parents } = one
    const found = open.findIndex((lane) => lane?.awaits === id && lane.until === undefined)
    const own = knot.refs?.find((ref) => !isTag(ref))
    const branch = own ?? open[found]?.branch
    const lane = found < 0 ? begin({ awaits: id, branch }) : found
    open.forEach((other, at) => {
      if (at !== lane && (other?.until === undefined ? other?.awaits === id : other.until <= row))
        open[at] = undefined
    })

    const [line, ...merged] = parents
    const add = (parent: string, at: number, first: boolean, short: boolean) =>
      links.push({
        key: linkKey({ from: parent, to: id }),
        from: row,
        to: rowOf.get(parent) ?? null,
        parent,
        first,
        lane: at,
        short,
      })
    if (line === undefined) open[lane] = undefined
    else {
      open[lane] = known.has(line)
        ? { awaits: line, branch }
        : { awaits: line, branch, loose: links.length }
      add(line, lane, true, false)
    }
    for (const parent of merged) {
      const joined = open.findIndex((lane) => lane?.awaits === parent && lane.until === undefined)
      if (joined >= 0) add(parent, joined, false, rowOf.get(parent) !== row + 1)
      else if (rowOf.has(parent))
        add(parent, take({ awaits: parent, branch: undefined }), false, false)
      // The log of one branch has none of what was merged. A lane for each would fill the page.
      else add(parent, take({ awaits: parent, branch: undefined, until: row + 1 }), false, true)
    }
    lanes = Math.max(lanes, open.length)
    rows.push({ id, index, lane, branch, merged })
  })
  return { rows, links, lanes, left: all.length - shown.length, problems }
}

/** The commit and everything before it on its own line, as `git log --first-parent` lists it. */
export function lineOf({ rows, links }: GraphLayout, id: string | undefined): ReadonlySet<string> {
  const line = new Set<string>()
  if (id === undefined || !rows.some((row) => row.id === id)) return line
  const next = new Map(
    links.flatMap(({ from, parent, first }) => (first ? [[rows[from]?.id, parent]] : [])),
  )
  for (let at: string | undefined = id; at !== undefined; at = next.get(at)) line.add(at)
  return line
}

/** `git-graph.css` has these too: where a mark stands in its row, and the room beside the lanes. */
const LINE = 18
const EDGE = 6
/** And how wide a lane is: they come closer together before they take more than a share of the page. */
const LANE = 20
const LEAST = 10
const SHARE = 0.36
/** From the middle of a mark to a wire. */
const AWAY = 8
/** How far a wire leads out below the last row. */
const OUT = 26

/** Row under row, and beside them the wires. */
export function placeCommits(
  { rows, links, lanes }: GraphLayout,
  sizes: Sizes,
  room: number,
): Plan {
  const lane = Math.min(LANE, Math.max(LEAST, (room * SHARE) / Math.max(1, lanes)))
  const xOf = (at: number) => EDGE + (at + 0.5) * lane
  const nodes = new Map<string, Point>()
  const lines: number[] = []
  let height = 0
  let widest = 0
  for (const { id } of rows) {
    const size = sizes.node(id)
    nodes.set(id, [size.width / 2, height + size.height / 2])
    lines.push(height + LINE)
    height += size.height
    widest = Math.max(widest, size.width)
  }
  const last = rows.length - 1
  if (links.some(({ from, to, short }) => to === null && (!short || from === last)))
    height += OUT - LINE

  const paths = new Map<string, readonly Point[]>()
  for (const { key, from, to, lane: runs, short } of links) {
    const x = xOf(runs)
    const start: Point = [xOf(rows[from]?.lane ?? 0), (lines[from] ?? 0) + AWAY]
    const next = lines[from + 1]
    const below = next === undefined ? height : next - AWAY
    const path = start[0] === x ? [start] : curveDown(start, [x, below])
    if (to !== null && !short) {
      const end: Point = [xOf(rows[to]?.lane ?? 0), (lines[to] ?? 0) - AWAY]
      if (to === from + 1) {
        paths.set(key, start[0] === end[0] ? [end, start] : curveDown(end, start))
        continue
      }
      if (end[0] === x) path.push(end)
      else path.push(...curveDown([x, (lines[to - 1] ?? 0) + AWAY], end))
    } else if (!short) path.push([x, height])
    // Another commit stands below it in the same lane, and is not the one it leads to.
    else if (path.length === 1) path.push([x, (start[1] + below) / 2])
    // What works runs up, to the commit that it is about.
    paths.set(key, path.reverse())
  }
  // The names need no wires, so the drawing is only as wide as the lanes. It stays sharp in a long
  // history, where all of the width would be more than a browser draws.
  const beside = 2 * EDGE + lanes * lane
  const width = rows.length === 0 || widest > room + 1 ? Math.max(room, widest) : beside
  return { width, height, nodes, paths }
}
