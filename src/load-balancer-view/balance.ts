import type { Signal } from '../engine/signal'
import { placeOf } from '../hash-ring/hash'
import type { Frame } from '../player/frame'

/**
 * Who gets the next request.
 *
 * - `round-robin`: one server after the other
 * - `weighted`: the same, but a server with weight 2 gets twice as many
 * - `least-connections`: the server with the fewest open requests, or the next in turn
 * - `random`: any of them. The same `seed` always gives the same ones
 * - `hash`: the same key always goes to the same server, while that one is there
 */
export type BalanceRule = 'round-robin' | 'weighted' | 'least-connections' | 'random' | 'hash'

export interface BalancedServer {
  id: string
  /** Shown instead of the id. */
  label?: string | undefined
  /** Its share when the rule is `weighted`. With 0 it gets nothing, whatever the rule. */
  weight?: number | undefined
  /**
   * How it is. A `failed` or `down` one loses what it works on and gets nothing new. An `open` one
   * finishes its work, but gets nothing new.
   */
  signal?: Signal | undefined
}

export interface BalancedRequest {
  /** When it comes, in seconds. */
  at: number
  /** Seconds that a server works on it. */
  takes: number
  /** Which client sends it. */
  from?: string | undefined
  /** For the rule `hash`. The client, when left out. */
  key?: string | undefined
}

/** From `at` on a server is in another state. */
export interface ServerChange {
  at: number
  server: string
  signal: Signal
}

export interface BalanceInput {
  servers: readonly BalancedServer[]
  rule: BalanceRule
  requests: readonly BalancedRequest[]
  /** Servers that fail, come back or get slow. */
  changes?: readonly ServerChange[] | undefined
  /** How many times longer a server needs, by its id. For example `{ "b": 4 }`. */
  slow?: Readonly<Record<string, number>> | undefined
  /** For the rule `random`. */
  seed?: number | string | undefined
}

export interface ServerLoad {
  /** Requests that it works on now. */
  open: number
  /** Requests that it has finished. */
  done?: number | undefined
  /** Requests that broke off because the server failed. */
  lost?: number | undefined
}

/**
 * One step, as plain JSON. For example `{ "caption": "B is free, so it gets the next one.",
 * "loads": { "a": { "open": 2 }, "b": { "open": 1 } }, "request": { "server": "b" } }`.
 */
export interface LoadBalancerFrame extends Frame {
  /** What each server has to do, by its id. This step's request is counted already. */
  loads: Readonly<Record<string, ServerLoad>>
  /** The request of this step. Without a server nobody could take it. */
  request?: { from?: string | undefined; server?: string | undefined } | undefined
  /** Requests that nobody could take, so far. */
  refused?: number | undefined
  /** Servers that are in another state than in `servers`, by their ids. */
  signals?: Readonly<Record<string, Signal>> | undefined
}

export interface Assignment {
  /** Its place in the list of requests that you gave. */
  request: number
  at: number
  /** Undefined when nobody could take it. */
  server?: string | undefined
  /** When it is finished, or when it broke off. */
  ends?: number | undefined
  /** Its server failed before it was finished. */
  lost?: boolean | undefined
}

/** Millionths of a second. Without it, 0.1 + 0.2 would end a little after 0.3. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6

export const isDead = (signal: Signal | undefined) => signal === 'failed' || signal === 'down'

/** A weight that can be used. A wrong one counts as 1. */
export const readWeight = (weight = 1) => (Number.isFinite(weight) && weight >= 0 ? weight : 1)

interface Work {
  ends: number
  assignment: Assignment
}

interface State {
  id: string
  weight: number
  signal: Signal | undefined
  /** The one that ends next comes first. */
  open: Work[]
  done: number
  lost: number
  /** For `weighted`: how long it has waited for its turn. */
  credit: number
}

/** The moment after a request came or a server changed. */
export interface BalanceEvent {
  at: number
  assignment?: Assignment | undefined
  from?: string | undefined
  change?: ServerChange | undefined
  loads: Record<string, ServerLoad>
  signals: Record<string, Signal>
  refused: number
}

function run(input: BalanceInput, tell?: (event: BalanceEvent) => void): Assignment[] {
  const { rule, slow = {}, seed = 0 } = input
  const states = [...new Map(input.servers.map((one) => [one.id, one])).values()].map(
    ({ id, weight, signal }): State => ({
      id,
      weight: readWeight(weight),
      signal,
      open: [],
      done: 0,
      lost: 0,
      credit: 0,
    }),
  )
  const byId = new Map(states.map((state) => [state.id, state]))
  const assignments: Assignment[] = []
  let refused = 0
  /** Place of the one who gets the next request, if it can. */
  let turn = 0

  const canTake = ({ signal, weight }: State) => weight > 0 && !isDead(signal) && signal !== 'open'
  const inTurn = (fits: (state: State) => boolean): State | undefined => {
    for (let i = 0; i < states.length; i++) {
      const state = states[(turn + i) % states.length]
      if (state && fits(state)) return state
    }
    return undefined
  }
  const best = (free: readonly State[], rate: (state: State) => number) =>
    free.reduce<State | undefined>((a, b) => (a && rate(a) >= rate(b) ? a : b), undefined)

  const choose = (nth: number, key: string): State | undefined => {
    const free = states.filter(canTake)
    switch (rule) {
      case 'least-connections': {
        const fewest = free.reduce((least, { open }) => Math.min(least, open.length), Infinity)
        return inTurn((state) => canTake(state) && state.open.length === fewest)
      }
      case 'weighted': {
        // Everybody gets credit, and the one with the most of it pays for all. So a heavy server
        // does not get its requests in one row.
        let total = 0
        for (const state of free) {
          state.credit = tidy(state.credit + state.weight)
          total += state.weight
        }
        const chosen = best(free, ({ credit }) => credit)
        if (chosen) chosen.credit = tidy(chosen.credit - total)
        return chosen
      }
      case 'random':
        return free[Math.floor((placeOf(`${seed} ${nth}`) / 360) * free.length)]
      case 'hash':
        // Each server draws a number for the key. When one is lost, only its own keys move.
        return best(free, ({ id }) => placeOf(`${id} ${key}`))
      default:
        return inTurn(canTake)
    }
  }

  const finish = (at: number) => {
    for (const state of states) {
      let ended = 0
      while (ended < state.open.length && (state.open[ended]?.ends ?? 0) <= at) ended++
      state.open.splice(0, ended)
      state.done += ended
    }
  }
  const report = (event: Pick<BalanceEvent, 'at' | 'assignment' | 'from' | 'change'>) =>
    tell?.({
      ...event,
      refused,
      loads: Object.fromEntries(
        states.map(({ id, open, done, lost }) => [
          id,
          { open: open.length, done, ...(lost > 0 ? { lost } : {}) },
        ]),
      ),
      signals: Object.fromEntries(
        states.flatMap(({ id, signal }) => (signal === undefined ? [] : [[id, signal]])),
      ),
    })

  const alter = (change: ServerChange) => {
    const state = byId.get(change.server)
    if (!state) return
    finish(change.at)
    state.signal = change.signal
    if (!canTake(state)) state.credit = 0
    if (isDead(change.signal)) {
      state.lost += state.open.length
      for (const { assignment } of state.open)
        Object.assign(assignment, { ends: change.at, lost: true })
      state.open = []
    }
    report({ at: change.at, change })
  }

  const accept = ({ at, takes, from, key = from }: BalancedRequest, request: number) => {
    finish(at)
    const state = choose(request, key ?? String(request))
    const assignment: Assignment = { request, at }
    assignments.push(assignment)
    if (state) {
      const factor = slow[state.id] ?? 1
      const time = (Number.isFinite(takes) ? Math.max(0, takes) : 0) * (factor > 0 ? factor : 1)
      const ends = tidy(at + time)
      Object.assign(assignment, { server: state.id, ends })
      let place = state.open.length
      while (place > 0 && (state.open[place - 1]?.ends ?? 0) > ends) place--
      state.open.splice(place, 0, { ends, assignment })
      turn = states.indexOf(state) + 1
    } else refused++
    report({ at, assignment, from })
  }

  const events = [
    // A change comes before a request of the same moment.
    ...(input.changes ?? []).map((change) => ({ at: change.at, run: () => alter(change) })),
    ...input.requests.map((one, i) => ({ at: one.at, run: () => accept(one, i) })),
  ]
    .filter(({ at }) => Number.isFinite(at))
    .toSorted((a, b) => a.at - b.at)
  for (const event of events) event.run()

  const end = assignments.reduce(
    (last, { ends = last }) => Math.max(last, ends),
    events.at(-1)?.at ?? 0,
  )
  finish(end)
  if (events.length > 0) report({ at: end })
  return assignments
}

/**
 * Says for each request which server gets it, and when it is finished. The answer is in the order
 * of time, also when the requests are not.
 */
export const balanceRequests = (input: BalanceInput): Assignment[] => run(input)

const STATES: Partial<Record<Signal, string>> = {
  failed: 'fails',
  down: 'fails',
  strained: 'gets slow',
  open: 'gets no new requests',
}

/**
 * Makes the frames: one for the start, one for each request and each change, and one for the end,
 * when all is finished. `say` writes the captions.
 */
export function balancerFrames(
  input: BalanceInput,
  say?: (event: BalanceEvent) => string,
): LoadBalancerFrame[] {
  const names = new Map(input.servers.map(({ id, label = id }) => [id, label]))
  const tell = ({ at, assignment, change }: BalanceEvent): string => {
    if (change) {
      const name = names.get(change.server) ?? change.server
      return `At ${at} s ${name} ${STATES[change.signal] ?? 'is there again'}.`
    }
    if (!assignment) return 'All requests are finished.'
    if (assignment.server === undefined)
      return `At ${at} s a request comes, but no server can take it.`
    return `At ${at} s a request goes to ${names.get(assignment.server)}.`
  }
  const events: BalanceEvent[] = []
  run(input, (event) => events.push(event))
  return [
    {
      caption: 'No request has come yet.',
      loads: Object.fromEntries(input.servers.map(({ id }) => [id, { open: 0, done: 0 }])),
    },
    ...events.map((event): LoadBalancerFrame => {
      const { assignment, from, loads, signals, refused } = event
      return {
        caption: (say ?? tell)(event),
        loads,
        signals,
        ...(refused > 0 ? { refused } : {}),
        ...(assignment
          ? {
              request: {
                ...(from === undefined ? {} : { from }),
                ...(assignment.server === undefined ? {} : { server: assignment.server }),
              },
            }
          : {}),
      }
    }),
  ]
}
