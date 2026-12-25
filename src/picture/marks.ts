import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'

/**
 * What a part of a picture is in this step.
 *
 * - `active`: the step is about this part
 * - `done`: dealt with, visited, sorted or filled in
 * - `muted`: ruled out, or not part of this step
 * - `wrong`: a mistake, a failure or a dead end
 */
export type Mark = 'active' | 'done' | 'muted' | 'wrong'

/** `waiting` is for a graph: found, but not visited yet. */
export type GraphMark = Mark | 'waiting'

/** The parts that carry each mark, for example `{ active: [3], done: [0, 1] }`. */
export type Marks<Key, Name extends string = Mark> = {
  readonly [One in Name]?: readonly Key[] | undefined
}

/** The strongest first. It wins when a part is listed under two marks. */
const ORDER: readonly GraphMark[] = ['wrong', 'active', 'waiting', 'done', 'muted']

export const MARK_WORDS: Readonly<Record<GraphMark, string>> = {
  active: 'active',
  done: 'done',
  muted: 'ruled out',
  wrong: 'wrong',
  waiting: 'waiting',
}

export function readMarks<Key, Name extends GraphMark>(
  marks: Marks<Key, Name> | undefined,
  nameOf: (key: Key) => string = String,
): ReadonlyMap<string, GraphMark> {
  const all: Marks<Key, GraphMark> = marks ?? {}
  const found = new Map<string, GraphMark>()
  for (const mark of ORDER.toReversed()) {
    for (const key of all[mark] ?? []) found.set(nameOf(key), mark)
  }
  return found
}

export interface LinkLook {
  signal: Signal
  strands: 1 | 2 | 3
  /** Lit share from 0 to 1, when it is not the signal's own. */
  value?: number | undefined
  /** Lit earlier, so it steps back behind what is lit now. */
  past?: boolean | undefined
  /** What the wire shows once the light has arrived. */
  after?: Signal | undefined
  /** A new number makes the light run again. */
  turn?: number | undefined
  /** Its own colour while nothing is wrong. */
  color?: Tone | undefined
}

/** `oneWay` puts light on a wire at rest, which shows where it leads. */
export function linkLook(mark: GraphMark | undefined, oneWay = false): LinkLook {
  switch (mark) {
    case 'active':
      return { signal: 'lit', strands: 3 }
    case 'done':
      return { signal: 'lit', strands: 3, past: true }
    case 'wrong':
      return { signal: 'failed', strands: 3 }
    case 'muted':
      return { signal: 'idle', strands: 1 }
    default:
      return { signal: oneWay ? 'live' : 'idle', strands: 3 }
  }
}
