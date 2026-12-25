import type { Signal } from '../engine/signal'

export interface TraceSpan {
  id: string
  /** Id of the span that started it. Without one, or when that span is missing, it stands on its own. */
  parent?: string | undefined
  label: string
  /** The program it ran in. */
  service?: string | undefined
  /** Milliseconds, counted from any moment, as long as it is the same one for all of them. */
  start: number
  end: number
  /** `failed` for an error, `busy` for what has not ended yet. */
  signal?: Signal | undefined
}

export interface Span {
  id: string
  /** As the page gave it. */
  span: TraceSpan
  children: Span[]
  start: number
  end: number
  /** False when the page did not say when it ran. It has a row, but nothing is drawn in it. */
  timed: boolean
}

export interface Request {
  roots: readonly Span[]
  byId: ReadonlyMap<string, Span>
  start: number
  end: number
  /** What is wrong with the list, in words for a developer. */
  problems: readonly string[]
}

function readTime(span: TraceSpan): Pick<Span, 'start' | 'end' | 'timed'> & { wrong: string } {
  const start = [span.start, span.end].find(Number.isFinite)
  if (start === undefined) return { start: 0, end: 0, timed: false, wrong: 'has no time' }
  const wrong = span.end >= start ? '' : 'does not end after it starts'
  return { start, end: wrong ? start : span.end, timed: true, wrong }
}

/** Who started whom, with children in the order they began. */
export function readSpans(spans: readonly TraceSpan[]): Request {
  const problems: string[] = []
  const byId = new Map<string, Span>()
  let [start, end] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
  for (const span of spans) {
    const { id } = span
    if (byId.has(id)) {
      problems.push(`span "${id}" is listed more than once`)
      continue
    }
    const { wrong, ...time } = readTime(span)
    if (wrong) problems.push(`span "${id}" ${wrong}`)
    byId.set(id, { id, span, children: [], ...time })
    if (!time.timed) continue
    start = Math.min(start, time.start)
    end = Math.max(end, time.end)
  }
  if (end < start) [start, end] = [0, 0]

  const above = new Map<Span, Span>()
  for (const one of byId.values()) {
    const parent = byId.get(one.span.parent ?? '')
    if (parent) above.set(one, parent)
  }
  const checked = new Set<Span>()
  for (const one of byId.values()) {
    const way = new Set<Span>()
    let at: Span | undefined = one
    for (; at && !checked.has(at) && !way.has(at); at = above.get(at)) way.add(at)
    if (at && way.has(at)) {
      problems.push(`span "${at.id}" is inside itself`)
      above.delete(at)
    }
    for (const seen of way) checked.add(seen)
  }

  const roots: Span[] = []
  for (const one of byId.values()) (above.get(one)?.children ?? roots).push(one)
  const inTime = (a: Span, b: Span) => a.start - b.start
  roots.sort(inTime)
  for (const one of byId.values()) one.children.sort(inTime)
  return { roots, byId, start, end, problems }
}

export interface Row {
  one: Span
  level: number
  position: number
  siblings: number
  /** Undefined when there is nothing in it. */
  open: boolean | undefined
  parent: Span | null
  /**
   * What is drawn before the name, from the outside in, as in `| T`. One text and not a list, so
   * that equal rows are the same to React.
   */
  rails: string
}

/** Levels that move a name to the right. Deeper ones stay where they are, or it would have no room. */
const DEEPEST = 9

/** The spans that can be seen, from top to bottom. */
export function openRows(roots: readonly Span[], folded: ReadonlySet<string>): Row[] {
  const rows: Row[] = []
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail = [{ list: roots, at: 0, parent: null as Span | null, rails: '' }]
  for (let here = trail.at(-1); here; here = trail.at(-1)) {
    const one = here.list[here.at]
    if (!one) {
      trail.pop()
      continue
    }
    here.at++
    const level = trail.length
    const isLast = here.at === here.list.length
    const open = one.children.length > 0 ? !folded.has(one.id) : undefined
    const rails = (more: string) => (level === 1 ? '' : (here.rails + more).slice(-DEEPEST))
    rows.push({
      one,
      level,
      position: here.at,
      siblings: here.list.length,
      open,
      parent: here.parent,
      rails: rails(isLast ? 'L' : 'T'),
    })
    if (open)
      trail.push({ list: one.children, at: 0, parent: one, rails: rails(isLast ? ' ' : '|') })
  }
  return rows
}

/** A stretch of time in which the whole request waited for this one span. */
export interface Piece {
  id: string
  from: number
  to: number
}

interface Visit {
  /** Null for the request itself, which has no span of its own when it has several roots. */
  id: string | null
  start: number
  /** Children that may still hold it up, the last one to end at the end of the list. */
  open: Span[]
  /** Everything after this moment is explained. */
  now: number
}

/**
 * Clocks differ between computers, so a child can seem to end after its parent, or after the next one
 * began. Up to this share of its own length that is the clock. Above it, it really went on.
 */
const CLOCK = 0.1

const byEnd = (spans: readonly Span[]) => spans.toSorted((a, b) => a.end - b.end)

/**
 * What the request waited for, from its start to its end. Read backwards: before a span could end,
 * its child that ended last had to end, and before that one could start, the child that ended last
 * before it. What ran beside them held nothing up, and nor did what went on after its parent.
 */
export function criticalPath({ roots, start, end }: Request): Piece[] {
  const pieces: Piece[] = []
  const add = (id: string | null, from: number, to: number) => {
    if (id !== null && to > from) pieces.push({ id, from, to })
  }
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail: Visit[] = [{ id: null, start, open: byEnd(roots), now: end }]
  for (let here = trail.at(-1); here; here = trail.at(-1)) {
    const child = here.open.pop()
    if (!child) {
      add(here.id, here.start, here.now)
      trail.pop()
      const above = trail.at(-1)
      if (above) above.now = here.start
      continue
    }
    const from = Math.max(child.start, here.start)
    const to = Math.min(child.end, here.now)
    if (child.end - to > CLOCK * (child.end - child.start) || to <= from) continue
    add(here.id, to, here.now)
    here.now = to
    trail.push({
      id: child.id,
      start: from,
      open: byEnd(child.children),
      now: to,
    })
  }
  return pieces.reverse()
}

/** Shares of the time, and the row, of every corner of a wire. */
export type Corner = readonly [at: number, row: number]

interface Step {
  row: number
  from: number
  to: number
  /** Nothing ran right before it. */
  apart: boolean
}

/**
 * Up to its parent and down to the next child, or down to a child and up again: for less than these
 * shares of the time, the wire would run twice through the same place.
 */
const SHORT_WAIT = 0.025
const SHORT_VISIT = 0.006

const lengthOf = ({ from, to }: Step) => to - from

function isDetour(before: Step, step: Step, after: Step): boolean {
  const length = lengthOf(step)
  if (before.row > step.row && after.row > step.row) return length < SHORT_WAIT
  if (before.row > step.row || after.row > step.row) return false
  // In thousands of spans every visit is short. The ones that took the time still count.
  return length < SHORT_VISIT && length < lengthOf(before) && length < lengthOf(after)
}

/**
 * The critical path as it runs over the rows that are open. A span that is folded away is part of
 * the row it is folded into.
 */
export function pathOver(
  pieces: readonly Piece[],
  { start, end }: Pick<Request, 'start' | 'end'>,
  rowOf: (id: string) => number,
): Corner[][] {
  const share = (time: number) => (time - start) / (end - start || 1)
  const steps: Step[] = []
  pieces.forEach(({ id, from, to }, i) => {
    const before = pieces[i - 1]
    let next: Step = {
      row: rowOf(id),
      from: share(from),
      to: share(to),
      apart: before === undefined || before.to < from,
    }
    for (;;) {
      const [last, earlier] = [steps.at(-1), steps.at(-2)]
      if (!last || next.apart) break
      if (last.row === next.row) next = { ...last, to: next.to }
      else if (!earlier || last.apart || !isDetour(earlier, last, next)) break
      steps.pop()
    }
    steps.push(next)
  })
  const lines: Corner[][] = []
  for (const { row, from, to, apart } of steps) {
    const line = lines.at(-1)
    if (!line || apart)
      lines.push([
        [from, row],
        [to, row],
      ])
    else line.push([line.at(-1)?.[0] ?? from, row], [to, row])
  }
  return lines
}

/** The parts of a wire between two rows. */
export function clipRows(line: readonly Corner[], first: number, last: number): Corner[][] {
  const parts: Corner[][] = []
  let part: Corner[] = []
  const inside = (row: number) => Math.min(last, Math.max(first, row))
  line.forEach(([at, row], i) => {
    const before = line[i - 1]
    if (!before) return
    if (Math.max(before[1], row) < first || Math.min(before[1], row) > last) return
    if (part.length === 0) part.push([before[0], inside(before[1])])
    part.push([at, inside(row)])
    if (row >= first && row <= last) return
    parts.push(part)
    part = []
  })
  if (part.length > 1) parts.push(part)
  return parts
}
