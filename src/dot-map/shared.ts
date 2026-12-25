import type { Signal } from '../engine/signal'
import type { DotMapConnection, DotMapPlace } from './dot-map'

const WORDS: Record<Signal, string> = {
  idle: '',
  lit: '',
  live: 'working',
  busy: 'busy',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'not connected',
}

/** What a map and a globe say about a place instead of its wires. */
export function describeInEnglish(
  { signal = 'idle' }: DotMapPlace,
  connections: readonly DotMapConnection[],
): string {
  const list = connections
    .map(({ label, signal }) => (WORDS[signal] ? `${label} (${WORDS[signal]})` : label))
    .join(', ')
  return [WORDS[signal] && `Is ${WORDS[signal]}.`, list && `Connected to ${list}.`]
    .filter(Boolean)
    .join(' ')
}

/** What can be used of a list from a page, which may be `null` or have holes when it is loaded. */
export const itemsOf = <T extends object>(list: readonly T[] | null | undefined): T[] =>
  Array.isArray(list) ? list.filter((item) => typeof item === 'object' && item !== null) : []
