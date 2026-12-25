import type { Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import type { Line } from './plot'
import { inside, type Rows, rounded, routeOf, type Taken, type Window } from './route'
import { type Need, type Row, signalOf, type Work } from './tasks'

/** Half the size of the mark of a milestone, and half the height of a bar. */
export const MARK = 9
export const HALF = 10
/** A task can be too short to see, but not too short to draw. */
export const SHORTEST = 8
/** With more wires than this between tasks, those that say the most are drawn. */
const MOST = 240
/** A bar longer than this is drawn only where it can be seen. */
const LONG = 2400

export interface Scene {
  rows: readonly Row[]
  rowOf: (key: string) => number | undefined
  /** Rows that are drawn. */
  first: number
  last: number
  window: Window
  /** Height of a row, and where in it a bar has its middle. */
  height: number
  middle: number
  /** Pixels from the start of the sheet. */
  xOf: (day: number) => number
  today: number | null
  critical: ReadonlySet<Work | Need>
  /** The task that the keyboard is on, or that somebody holds. */
  active: string | null
  color: Tone | undefined
  /** What the page is saving, or has just refused. */
  phaseOf: (key: string) => string | undefined
}

/** Where a task is drawn, from left to right. */
export function placeOf(work: Work, xOf: Scene['xOf']): readonly [left: number, right: number] {
  if (work.milestone) {
    const x = xOf(work.from + (work.start?.whole ? 0.5 : 0))
    return [x - MARK, x + MARK]
  }
  const [left, right] = [xOf(work.from), xOf(work.to)]
  // One pixel stays free, so that two in a row are two.
  return [left + 1, Math.max(right - 1, left + SHORTEST)]
}

const isDamage = (signal: Signal) => signal === 'failed' || signal === 'down'
const isWork = (signal: Signal) => signal === 'live' || signal === 'busy'

/** How the wire between two tasks looks, and how much it has to say. */
function lookOf(need: Need, scene: Scene): Omit<Line, 'id' | 'points'> & { weight: number } {
  const { from, to, early, loop } = need
  const { active, critical, today, color } = scene
  if (loop) return { signal: 'failed', look: 'early', weight: 4 }
  if (early) return { signal: 'strained', look: 'early', weight: 4 }
  if (from.key === active || to.key === active)
    return { signal: 'lit', look: 'strong', color, weight: 5 }
  const before = signalOf(from, today)
  const after = signalOf(to, today)
  if (isDamage(before)) return { signal: 'failed', look: 'link', weight: 3 }
  if (critical.has(need)) return { signal: 'live', value: 1, look: 'strong', color, weight: 3 }
  if (isWork(after)) return { signal: 'live', look: 'link', color, weight: 2 }
  return before === 'done' && after === 'done'
    ? { signal: 'done', look: 'link', color, weight: 1 }
    : { signal: 'idle', look: 'link', weight: 0 }
}

/** Everything that is drawn in one part of the sheet, from the back to the front. */
export function linesOf(scene: Scene, needs: readonly Need[]): Line[] {
  const { rows, rowOf, first, last, window, height, middle, xOf, today, color, phaseOf } = scene
  const taken = new Map<number, Taken>()
  const takenAt = (index: number): Taken => {
    const known = taken.get(index)
    if (known !== undefined) return known
    const row = rows[index]
    let place: Taken = null
    if (row?.kind === 'task' && row.work.timed) place = placeOf(row.work, xOf)
    else if (row?.kind === 'group' && row.from <= row.to) place = [xOf(row.from), xOf(row.to)]
    taken.set(index, place)
    return place
  }
  const geometry: Rows = { height, middle, half: HALF, takenAt }

  const links = needs
    .flatMap((need) => {
      const [a, b] = [rowOf(need.from.key), rowOf(need.to.key)]
      if (a === undefined || b === undefined || a === b) return []
      if (!need.from.timed || !need.to.timed) return []
      if (Math.max(a, b) < first || Math.min(a, b) > last) return []
      const [start, end] = [takenAt(a), takenAt(b)]
      if (!start || !end) return []
      const [left, right] = [Math.min(start[1], end[0]) - 20, Math.max(start[1], end[1]) + 20]
      if (right < window.left || left > window.right) return []
      return [{ need, a, b, start, end, style: lookOf(need, scene) }]
    })
    .sort((one, other) => one.style.weight - other.style.weight)
    .slice(-MOST)
    .flatMap(({ need, a, b, start, end, style }): Line[] => {
      const { weight: _, ...look } = style
      // The tip of a milestone is in its middle.
      const right = need.to.milestone ? (end[0] + end[1]) / 2 + 3 : end[1]
      const corners = routeOf({ x: start[1], row: a, left: end[0], right, to: b }, geometry)
      return inside(corners, window).map((part, i) => ({
        id: `${need.id}\n${i}`,
        points: rounded(part),
        ...look,
      }))
    })

  const bars: Line[] = []
  const lineFor = (
    id: string,
    index: number,
    [from, to]: readonly [number, number],
    look: Omit<Line, 'id' | 'points'>,
  ) => {
    const y = index * height + middle
    if (to < window.left || from > window.right) return
    if (to - from <= LONG) {
      bars.push({
        id,
        points: [
          [from, y],
          [to, y],
        ],
        ...look,
      })
      return
    }
    // The seen part has a share of its own. Its name changes with it, or the light would run.
    const [left, right] = [Math.max(from, window.left), Math.min(to, window.right)]
    const lit = from + (look.value ?? 0) * (to - from)
    const value = Math.min(1, Math.max(0, (lit - left) / (right - left || 1)))
    const points: Point[] = [
      [left, y],
      [right, y],
    ]
    const own = look.value === undefined ? look : { ...look, value }
    bars.push({ id: `${id}\n${left} ${right}`, points, ...own })
  }
  for (let index = first; index < Math.min(last, rows.length); index++) {
    const row = rows[index]
    const place = takenAt(index)
    if (!row || !place) continue
    if (row.kind === 'group') {
      const { progress: value } = row
      lineFor(row.key, index, place, {
        signal: value === 1 ? 'done' : 'idle',
        value,
        look: 'group',
        color,
      })
      continue
    }
    const { work } = row
    if (work.milestone) continue
    const phase = phaseOf(work.key)
    const signal = phase === 'busy' ? 'busy' : phase === 'failed' ? 'failed' : signalOf(work, today)
    const centre = (place[0] + place[1]) / 2
    const ends = [Math.min(place[0] + 5, centre - 2), Math.max(place[1] - 5, centre + 2)] as const
    lineFor(work.key, index, ends, {
      signal,
      value: phase || signal === 'done' || signal === 'failed' ? undefined : work.progress,
      look: 'bar',
      color: work.task.color ?? color,
    })
  }

  const now: Line[] = []
  if (today !== null) {
    const x = xOf(today + 0.5)
    if (x >= window.left && x <= window.right) {
      now.push({
        id: '\ntoday',
        points: [
          [x, window.top],
          [x, window.bottom],
        ],
        signal: 'lit',
        look: 'today',
      })
    }
  }
  return [...now, ...links, ...bars]
}
