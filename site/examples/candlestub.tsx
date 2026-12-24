import { useRef, useState } from 'react'
import {
  type Signal,
  WireGraph,
  type WireGraphHandle,
  type WireGraphLink,
  type WireGraphNode,
} from '../../src'

type Change = { signal: Signal; note?: string }

interface Failure {
  words: string
  /** The part where it shows most, brought into view on a narrow screen. */
  look: string
  /** What is no longer well, by node, and by link as `from to`. */
  changes: Record<string, Change>
}

const NAMES: Record<string, string> = {
  deposit: 'a deposit',
  transfer: 'a transfer',
  rent: 'the rent',
  log: 'log',
  disk: 'disk',
  table: 'table',
  receipt: 'your receipt',
  balance: 'your balance',
}
const LINKS: WireGraphLink[] = [
  { from: 'deposit', to: 'log', needs: 'optional' },
  { from: 'transfer', to: 'log', needs: 'optional' },
  { from: 'rent', to: 'log', needs: 'optional' },
  { from: 'log', to: 'disk' },
  { from: 'log', to: 'table' },
  { from: 'disk', to: 'receipt' },
  { from: 'table', to: 'balance' },
]
const WRITERS = ['deposit', 'transfer', 'rent']
const ENDS = ['receipt', 'balance']

const lostWriter = (id: string): Failure => ({
  words: 'One change never arrives. The others share the trip without it and never notice.',
  look: 'log',
  changes: {
    [id]: { signal: 'failed', note: 'gone' },
    [`${id} log`]: { signal: 'failed' },
  },
})
const FAILURES: Record<string, Failure> = {
  ...Object.fromEntries(WRITERS.map((id) => [id, lostWriter(id)])),
  log: {
    words: 'No log, no promise. New changes are refused, and no receipt is printed.',
    look: 'disk',
    changes: {
      log: { signal: 'failed', note: 'stopped' },
      disk: { signal: 'down', note: 'waits' },
      receipt: { signal: 'down', note: 'not printed' },
      table: { signal: 'strained', note: 'from before' },
      balance: { signal: 'strained', note: 'from before' },
      'log disk': { signal: 'down' },
      'log table': { signal: 'failed' },
      'disk receipt': { signal: 'down' },
      'table balance': { signal: 'strained' },
    },
  },
  disk: {
    words: 'Nothing is safe yet, so there is no receipt.',
    look: 'receipt',
    changes: {
      log: { signal: 'strained', note: 'waits' },
      disk: { signal: 'failed', note: 'stopped' },
      receipt: { signal: 'down', note: 'not printed' },
      'log disk': { signal: 'strained' },
      'disk receipt': { signal: 'down' },
    },
  },
  table: {
    words: 'The table is gone, so it is made again from the log. The balance is late, not wrong.',
    look: 'balance',
    changes: {
      table: { signal: 'failed', note: 'read again' },
      balance: { signal: 'strained', note: 'late' },
      'log table': { signal: 'strained' },
      'table balance': { signal: 'strained' },
    },
  },
}

/** How a change becomes safe. Any part can be stopped, and the words say what that means. */
export function Candlestub() {
  const graph = useRef<WireGraphHandle>(null)
  const [stopped, setStopped] = useState<string | null>(null)
  const failure = stopped ? FAILURES[stopped] : undefined
  const nodes = Object.entries(NAMES).map(([id, label]): WireGraphNode => {
    const { signal = 'live', note } = failure?.changes[id] ?? {}
    return { id, label, signal, note, disabled: ENDS.includes(id) }
  })
  const links = LINKS.map((link): WireGraphLink => {
    return { ...link, signal: failure?.changes[`${link.from} ${link.to}`]?.signal ?? 'live' }
  })
  const press = (id: string) => {
    const next = id === stopped ? null : id
    setStopped(next)
    graph.current?.scrollToNode(next ? (FAILURES[next]?.look ?? next) : id)
  }
  return (
    <>
      <p role="status" className="folio-words">
        {failure?.words ??
          'Three changes arrive together and share one trip to the disk. Press a part to stop it.'}
      </p>
      <WireGraph
        ref={graph}
        label="How Candlestub makes a change safe"
        nodes={nodes}
        links={links}
        onNodePress={press}
      />
    </>
  )
}
