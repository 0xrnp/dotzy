import type { Point } from '../engine/geometry'
import type { Plan, Sizes } from '../picture/stage'

export interface Mail {
  kind: 'message'
  from: string
  to: string
}

export interface Local {
  kind: 'note' | 'wait'
  on: string
}

export const actorKey = (id: string) => `actor ${id}`
export const lifeKey = (id: string) => `life ${id}`
export const textKey = (i: number) => `text ${i}`
export const wireKey = (i: number) => `wire ${i}`

const EDGE = 12
/** Between two actors, beside their names. */
const GAP = 40
/** Between the text of a message and the two lifelines. */
const BESIDE = 20
/** Between two things that happen. */
const PAUSE = 20
const LOOP = { width: 34, height: 24 }
/** Half the width of the bar that shows waiting. */
export const BAR = 6
/** Two actors do not get further apart than this, however much room there is. */
const FAR = 320

/** Actors side by side, and what happens between them from top to bottom. */
export function arrangeSequence(
  actors: readonly string[],
  events: readonly (Mail | Local)[],
  sizes: Sizes,
  room: number,
): Plan {
  const column = new Map(actors.map((id, i) => [id, i]))
  const width = (key: string) => sizes.node(key).width
  const last = actors.length - 1

  // Columns as far apart as their names and texts need, and wider when there is room.
  const gaps = actors
    .slice(1)
    .map((id, i) => (width(actorKey(actors[i] ?? '')) + width(actorKey(id))) / 2 + GAP)
  /** How far things reach over the first and the last actor. */
  let before = width(actorKey(actors[0] ?? '')) / 2
  let after = width(actorKey(actors[last] ?? '')) / 2
  const widen = (a: number, b: number, need: number) => {
    const [from, to] = [Math.min(a, b), Math.max(a, b)]
    for (let i = from; i < to; i++) gaps[i] = Math.max(gaps[i] ?? 0, need / (to - from))
  }
  events.forEach((event, i) => {
    const text = width(textKey(i))
    if (event.kind === 'message' && event.from !== event.to) {
      widen(column.get(event.from) ?? 0, column.get(event.to) ?? 0, text + 2 * BESIDE)
      return
    }
    const at = column.get(event.kind === 'message' ? event.from : event.on) ?? 0
    // A note stands on its lifeline, everything else beside it.
    const [left, right] =
      event.kind === 'note'
        ? [text / 2, text / 2]
        : event.kind === 'wait'
          ? at === last && at > 0
            ? [text - BAR, BAR]
            : [BAR, text - BAR]
          : [0, LOOP.width + 8 + text]
    if (at === 0) before = Math.max(before, left)
    else gaps[at - 1] = Math.max(gaps[at - 1] ?? 0, left + 14)
    if (at === last) after = Math.max(after, right)
    else gaps[at] = Math.max(gaps[at] ?? 0, right + 14)
  })
  const needed = gaps.reduce((a, b) => a + b, before + after + 2 * EDGE)
  const spare = Math.max(0, room - needed) / Math.max(1, gaps.length)
  const x = [EDGE + before]
  gaps.forEach((gap, i) => {
    x.push((x[i] ?? 0) + Math.max(gap, Math.min(FAR, gap + spare)))
  })
  const total = (x.at(-1) ?? 0) + after + EDGE

  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const head = Math.max(0, ...actors.map((id) => sizes.node(actorKey(id)).height))
  actors.forEach((id, i) => {
    nodes.set(actorKey(id), [x[i] ?? 0, EDGE + head / 2])
  })

  let y = EDGE + head + PAUSE
  events.forEach((event, i) => {
    const { width, height } = sizes.node(textKey(i))
    if (event.kind !== 'message') {
      const at = column.get(event.on) ?? 0
      const middle = x[at] ?? 0
      const aside = event.kind === 'note' ? 0 : (width / 2 - BAR) * (at === last && at > 0 ? -1 : 1)
      nodes.set(textKey(i), [middle + aside, y + height / 2])
      y += height + PAUSE
      return
    }
    const [from, to] = [x[column.get(event.from) ?? 0] ?? 0, x[column.get(event.to) ?? 0] ?? 0]
    if (from === to) {
      const middle = y + Math.max(height, LOOP.height) / 2
      const [top, bottom] = [middle - LOOP.height / 2, middle + LOOP.height / 2]
      nodes.set(textKey(i), [from + LOOP.width + 8 + width / 2, middle])
      paths.set(wireKey(i), [
        [from + 4, top],
        [from + LOOP.width, top],
        [from + LOOP.width, bottom],
        [from + 4, bottom],
      ])
      y += Math.max(height, LOOP.height) + PAUSE
      return
    }
    const sign = Math.sign(to - from)
    nodes.set(textKey(i), [(from + to) / 2, y + height / 2])
    y += height + 9
    paths.set(wireKey(i), [
      [from + sign * 5, y],
      [to - sign * 5, y],
    ])
    y += PAUSE
  })
  const height = y + EDGE / 2
  // As high as the whole drawing. The part behind the name is covered by it.
  actors.forEach((id, i) => {
    nodes.set(lifeKey(id), [x[i] ?? 0, height / 2])
  })
  return { width: Math.max(room, total), height, nodes, paths }
}
