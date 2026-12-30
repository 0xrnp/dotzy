import { amountOf, field, textAt } from '../plot/read'

/** Frames stand in one list, each before what it called, and the largest of those first. */
export interface Frame {
  name: string
  /** Place of the frame that called it, or -1. */
  parent: number
  /** With all that it called, and without. */
  whole: number
  own: number
  /** Place after the last frame in it. The first frame that it called is the one after it. */
  end: number
}

interface Sum {
  name: string
  whole: number
  own: number
  inside: Map<string, Sum>
}

interface Visit {
  raw: unknown
  sum: Sum
  children: readonly unknown[]
  next: number
  called: number
}

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : [])

/**
 * Reads the page's own objects once, and adds up what has the same name in the same place. Without
 * calling itself, because a stack can be deeper than the one of the browser.
 */
export function readFrames(input: unknown): { frames: Frame[]; problems: string[] } {
  const problems: string[] = []
  const root: Sum = { name: '', whole: 0, own: 0, inside: new Map() }
  const way: Visit[] = [{ raw: input, sum: root, children: listOf(input), next: 0, called: 0 }]
  const inside = new Set<unknown>()
  for (let visit = way.at(-1); visit; visit = way.at(-1)) {
    if (visit.next < visit.children.length) {
      const raw = visit.children[visit.next++]
      if (typeof raw !== 'object' || raw === null) continue
      const name = textAt(raw, 'name') || '(no name)'
      if (inside.has(raw)) {
        problems.push(`"${name}" is inside itself, and is left out there`)
        continue
      }
      let sum = visit.sum.inside.get(name)
      if (!sum) {
        sum = { name, whole: 0, own: 0, inside: new Map() }
        visit.sum.inside.set(name, sum)
      }
      inside.add(raw)
      way.push({ raw, sum, children: listOf(field(raw, 'children')), next: 0, called: 0 })
      continue
    }
    way.pop()
    inside.delete(visit.raw)
    const before = way.at(-1)
    if (!before) break
    const whole = Math.max(visit.called, amountOf(field(visit.raw, 'value')) ?? 0)
    visit.sum.whole += whole
    visit.sum.own += whole - visit.called
    before.called += whole
  }

  const frames: Frame[] = []
  const childrenOf = (sum: Sum) =>
    [...sum.inside.values()]
      .filter(({ whole }) => whole > 0 && Number.isFinite(whole))
      .sort((a, b) => b.whole - a.whole)
      .reverse()
  const open = childrenOf(root).map((sum) => ({ sum, parent: -1 }))
  for (let one = open.pop(); one; one = open.pop()) {
    const { name, whole, own } = one.sum
    const at = frames.length
    frames.push({ name, parent: one.parent, whole, own, end: at + 1 })
    for (const sum of childrenOf(one.sum)) open.push({ sum, parent: at })
  }
  for (let at = frames.length - 1; at >= 0; at--) {
    const { parent, end } = frames[at] as Frame
    const before = frames[parent]
    if (before) before.end = Math.max(before.end, end)
  }
  return { frames, problems }
}

/** The places of the frames that were called by the one at `parent`. */
export function called(frames: readonly Frame[], parent: number): number[] {
  const end = parent < 0 ? frames.length : (frames[parent]?.end ?? 0)
  const places: number[] = []
  for (let at = parent + 1; at < end; at = frames[at]?.end ?? end) places.push(at)
  return places
}

/** The places of the frames that a path of names leads through, as far as it leads. */
export function follow(frames: readonly Frame[], path: readonly string[]): number[] {
  const way: number[] = []
  for (const name of path) {
    const next = called(frames, way.at(-1) ?? -1).find((at) => frames[at]?.name === name)
    if (next === undefined) break
    way.push(next)
  }
  return way
}

export interface Tile {
  /** Place of the frame, or of the first one of those that are joined. */
  at: number
  /** Place after the last frame that it stands for when it is joined. */
  end: number
  /** How many frames are joined in it, or 0 for a frame of its own. */
  joined: number
  whole: number
  level: number
  /** Which tile called it, or -1. */
  parent: number
  /** The columns of dots that it has, without the last one, which stays dark between two frames. */
  left: number
  right: number
}

/** Dots that a frame needs: one that is lit and one that is dark. */
const NARROWEST = 2

/** Shares the width out. What is too narrow for a dot of its own is joined at the end of its row. */
export function layFrames(frames: readonly Frame[], base: number, columns: number): Tile[] {
  const top = base < 0 ? called(frames, -1) : [base]
  const total = top.reduce((sum, at) => sum + (frames[at]?.whole ?? 0), 0)
  if (!(total > 0)) return []
  const tiles: Tile[] = []
  const open: { tile: Tile; x: number }[] = []
  const share = (places: readonly number[], level: number, parent: number, from: number) => {
    const most = tiles[parent]?.right ?? columns
    const row: typeof open = []
    let x = from
    for (const [i, at] of places.entries()) {
      const { whole, end } = frames[at] as Frame
      const wide = (whole / total) * columns
      const last = frames[places.at(-1) ?? at]?.end ?? end
      const joined = wide < NARROWEST && last - at > 1 ? last - at : 0
      const sum = joined
        ? places.slice(i).reduce((all, one) => all + (frames[one]?.whole ?? 0), 0)
        : whole
      const left = Math.max(0, Math.min(most - 1, Math.round(x)))
      const next = x + (sum / total) * columns
      const right = Math.min(most, Math.max(left + 1, Math.round(next)))
      const tile = { at, end: joined ? last : end, joined, whole: sum, level, parent, left, right }
      row.push({ tile, x })
      if (joined) break
      x = next
    }
    for (const one of row.reverse()) open.push(one)
  }
  share(top, 0, -1, 0)
  for (let one = open.pop(); one; one = open.pop()) {
    const { tile, x } = one
    const place = tiles.push(tile) - 1
    if (!tile.joined) share(called(frames, tile.at), tile.level + 1, place, x)
  }
  return tiles
}

export interface Found {
  /** How many frames were found before each place, so that a range is quick to ask for. */
  before: Uint32Array
  count: number
  /** Their time together. One inside another is counted with it. */
  whole: number
}

/** Finds all frames with `search` in their name. */
export function findFrames(frames: readonly Frame[], search: string): Found | null {
  const wanted = search.trim().toLowerCase()
  if (!wanted) return null
  const before = new Uint32Array(frames.length + 1)
  let count = 0
  let whole = 0
  let covered = 0
  for (const [at, frame] of frames.entries()) {
    if (frame.name.toLowerCase().includes(wanted)) {
      count++
      if (at >= covered) {
        whole += frame.whole
        covered = frame.end
      }
    }
    before[at + 1] = count
  }
  return { before, count, whole }
}

export const isFound = (found: Found | null, { at, end, joined }: Tile): boolean =>
  found !== null && (found.before[joined ? end : at + 1] ?? 0) > (found.before[at] ?? 0)

export interface NameSum {
  name: string
  whole: number
  own: number
}

/** The time of every name, from all its places, with the most own time first. */
export function sumNames(frames: readonly Frame[]): NameSum[] {
  const sums = new Map<string, NameSum & { covered: number }>()
  for (const [at, { name, whole, own, end }] of frames.entries()) {
    const sum = sums.get(name) ?? { name, whole: 0, own: 0, covered: 0 }
    sums.set(name, sum)
    sum.own += own
    if (at < sum.covered) continue
    sum.whole += whole
    sum.covered = end
  }
  return [...sums.values()].sort((a, b) => b.own - a.own)
}
