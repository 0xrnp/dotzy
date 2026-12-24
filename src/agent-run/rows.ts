import type { Signal } from '../engine/signal'
import {
  type AgentStep,
  agentsTogether,
  isEnded,
  isPending,
  isStarted,
  type Summary,
  summarize,
  type Tidy,
  type Toggled,
} from './steps'

/** A piece of wire from the height of one row to the height of the next. */
export interface Link {
  id: string
  /** Lanes are counted from the left. The run itself is lane 0. */
  from: number
  to: number
  signal: Signal
  /** The piece starts or ends at a node, and stops short of it. */
  leaves: boolean
  arrives: boolean
}

export interface RunRow {
  key: string
  /** Null for a fold. */
  step: AgentStep | null
  fold: Summary | null
  openable: boolean
  open: boolean
  /** Work is going on in this very row, not under it. */
  now: boolean
  lane: number
  /** Lanes to keep clear on the left. */
  lanes: number
  /** How far the words are set in, so that steps inside a step can be told from it. */
  indent: number
  links: Link[]
  children: RunRow[]
}

export interface Arranged {
  /** From the start of the run to its first row. */
  start: Link[]
  rows: RunRow[]
}

interface Thread {
  id: string
  agent: AgentStep | null
  parent: Thread | null
  lane: number
  /** The row its wire leaves its parent's at. */
  leavesAt: number
  first: number
  last: number
  rows: number[]
}

/** More agents at once than this take turns on one lane, or there would be no room for words. */
const SIDE_BY_SIDE = 3

export function arrange(steps: readonly AgentStep[], tidied: Tidy, toggled: Toggled): Arranged {
  const flat: RunRow[] = []
  const threads: Thread[] = []

  const addThread = (id: string, thread: Omit<Thread, 'id' | 'last' | 'rows'>): Thread => {
    const added = { ...thread, id, last: thread.first, rows: [] }
    threads.push(added)
    return added
  }

  const addRow = (thread: Thread, row: Pick<RunRow, 'key' | 'step' | 'fold' | 'indent'>) => {
    const { step, fold } = row
    const opened = toggled.get(row.key)
    const parent = fold !== null || Boolean(step?.children?.length)
    const openable = parent || (step?.detail !== undefined && step.detail !== null)
    const byDefault = step
      ? parent
        ? !tidied.closed.has(step.id)
        : step.state === 'failed'
      : false
    const added: RunRow = {
      ...row,
      openable,
      open: openable && (opened ?? byDefault),
      now: false,
      lane: thread.lane,
      lanes: thread.lane + 1,
      links: [],
      children: [],
    }
    thread.rows.push(flat.length)
    flat.push(added)
    return added
  }

  /** `taken` is the last lane in use beside these steps. */
  const place = (
    siblings: readonly AgentStep[],
    thread: Thread,
    taken: number,
    indent: number,
    folding = true,
  ): RunRow[] => {
    const placed: RunRow[] = []
    for (let i = 0; i < siblings.length; ) {
      const step = siblings[i]
      if (!step) break
      const key = folding ? tidied.folds.get(step.id) : undefined
      if (key) {
        let end = i + 1
        while (tidied.folds.get(siblings[end]?.id ?? '') === key) end++
        const inside = siblings.slice(i, end)
        const row = addRow(thread, { key, step: null, fold: summarize(inside), indent })
        if (row.open) row.children = place(inside, thread, taken, indent, false)
        placed.push(row)
        i = end
        continue
      }
      if (step.kind !== 'agent') {
        const row = addRow(thread, { key: step.id, step, fold: null, indent })
        if (row.open && step.children) {
          row.children = place(step.children, thread, taken, indent + 1)
        }
        row.now = step.state === 'running' && !row.children.some(isBusy)
        placed.push(row)
        i++
        continue
      }
      const group = agentsTogether(siblings, i)
      const folded = folding ? group.findIndex((agent) => tidied.folds.has(agent.id)) : -1
      const together = folded < 0 ? group : group.slice(0, folded)
      const beside = together.length <= SIDE_BY_SIDE
      const leavesAt = flat.length - 1
      together.forEach((agent, n) => {
        const own = addThread(agent.id, {
          agent,
          parent: thread,
          lane: taken + 1 + (beside ? n : 0),
          leavesAt: beside ? leavesAt : flat.length - 1,
          first: flat.length,
        })
        const row = addRow(own, { key: agent.id, step: agent, fold: null, indent: 0 })
        if (row.open && agent.children) {
          row.children = place(agent.children, own, taken + (beside ? together.length : 1), 1)
        }
        row.now = agent.state === 'running' && !row.children.some(isBusy)
        own.last = flat.length - 1
        placed.push(row)
      })
      i += together.length
    }
    return placed
  }

  const main = addThread('', { agent: null, parent: null, lane: 0, leavesAt: -1, first: -1 })
  const rows = place(steps, main, 0, 0)
  main.last = flat.length - 1

  const start: Link[] = []
  for (const thread of threads) drawThread(thread, flat, start)
  flat.forEach((row, i) => {
    const above = i === 0 ? start : (flat[i - 1]?.links ?? [])
    row.lanes =
      1 + Math.max(row.lane, ...above.map((link) => link.to), ...row.links.map((link) => link.from))
  })
  return { start, rows }
}

/** A fold holds only steps that are over. */
const hasStarted = (row: RunRow | undefined) => Boolean(row && (!row.step || isStarted(row.step)))
const isBusy = (row: RunRow): boolean => row.now || row.children.some(isBusy)

/** What the wire after a row says, up to the next one on the same wire. */
function signalAfter(row: RunRow, next: RunRow | undefined): Signal {
  const { step } = row
  const goesOn = hasStarted(next)
  if (step === null) return 'done'
  if (row.children.length > 0 || step.kind === 'agent') {
    if (goesOn) return 'done'
    return step.state === 'running' && row.now ? 'busy' : 'idle'
  }
  switch (step.state) {
    case 'waiting':
      return 'idle'
    case 'running':
      return isPending(step) ? 'open' : goesOn ? 'done' : 'busy'
    case 'done':
      return 'done'
    case 'failed':
      return 'failed'
    case 'stopped':
      return 'open'
  }
}

function drawThread(thread: Thread, flat: readonly RunRow[], start: Link[]) {
  const { id, agent, parent, lane, leavesAt, first, last } = thread
  const add = (gap: number, link: Omit<Link, 'leaves' | 'arrives'>) => {
    const row = flat[gap]
    ;(row?.links ?? start).push({
      ...link,
      leaves: row?.lane === link.from,
      arrives: flat[gap + 1]?.lane === link.to,
    })
  }
  const along = (from: number, to: number, signal: Signal) => {
    for (let gap = from; gap < to; gap++) add(gap, { id, from: lane, to: lane, signal })
  }

  if (agent && parent) {
    const signal = isStarted(agent) ? 'done' : 'idle'
    add(leavesAt, { id: `${id} out`, from: parent.lane, to: lane, signal })
    along(leavesAt + 1, first, signal)
  } else {
    // Agents may come before the first row of the run's own.
    const [own = last] = thread.rows
    along(-1, Math.min(own, 0), hasStarted(flat[0]) ? 'done' : 'idle')
    along(0, own, hasStarted(flat[own]) && own === thread.rows[0] ? 'done' : 'idle')
  }

  thread.rows.forEach((at, i) => {
    const row = flat[at]
    if (!row) return
    const nextAt = thread.rows[i + 1]
    const next = nextAt === undefined ? undefined : flat[nextAt]
    const end = nextAt ?? last
    if (at < end) {
      add(at, { id, from: lane, to: lane, signal: signalAfter(row, next) })
      // Beside the rows of agents that branched off, it waits until it goes on by itself.
      const passed = next ? hasStarted(next) : agent && isEnded(agent)
      along(at + 1, end, passed ? 'done' : 'idle')
    }
  })

  const lastRow = flat[last]
  if (!lastRow) return
  const ownEnd = thread.rows.at(-1) === last
  const after = ownEnd ? signalAfter(lastRow, undefined) : 'idle'
  if (agent && parent && isEnded(agent)) {
    const signal = agent.state === 'failed' ? 'failed' : agent.state === 'stopped' ? 'open' : 'done'
    add(last, { id, from: lane, to: parent.lane, signal })
  } else if (agent && agent.state === 'running') {
    const thinking = ownEnd && after !== 'failed' && after !== 'open'
    add(last, { id, from: lane, to: lane, signal: thinking ? 'busy' : after })
  } else if (!agent && after !== 'done' && after !== 'idle') {
    add(last, { id, from: lane, to: lane, signal: after })
  }
}
