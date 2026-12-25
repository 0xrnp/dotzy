/** Where an item is: in the queue or with the dead letters, counted from 0, or with somebody. */
export type Spot = { in: 'queue' | 'dead'; at: number } | { in: 'hands'; of: string }

export interface Holding {
  queue: readonly (string | number)[]
  holds?: Readonly<Record<string, string | number | null>> | undefined
  dead?: readonly (string | number)[] | undefined
}

export type Way = 'in' | 'out' | 'back' | 'dead'
/** The wire between the queue, or the dead letters, and a producer or a worker. */
export const wireKey = (way: Way, name: string) => `${way} ${name}`

export function spotsOf({ queue, holds = {}, dead = [] }: Holding): Map<string, Spot> {
  const spots = new Map<string, Spot>()
  const put = (item: string | number | null, spot: Spot) => {
    if (item !== null) spots.set(String(item), spot)
  }
  for (const [of, item] of Object.entries(holds)) put(item, { in: 'hands', of })
  queue.forEach((item, at) => {
    put(item, { in: 'queue', at })
  })
  dead.forEach((item, at) => {
    put(item, { in: 'dead', at })
  })
  return spots
}

/** Also what a `CacheView` or an `EventLoopView` asks of `useTravel`. */
export interface Route {
  /** Keys of wires, in the order in which the item runs along them. */
  wires: readonly string[]
  /** It goes back to where it came from, against the direction of the wires. */
  reversed?: boolean | undefined
  /** Key of the node that it comes out of, when it was not in the picture before. */
  from?: string | undefined
}

/** Which wires each item ran along between two steps. What only moved up in the queue has none. */
export function routesOf(
  before: ReadonlyMap<string, Spot>,
  now: ReadonlyMap<string, Spot>,
  producers: ReadonlySet<string>,
): Map<string, Route> {
  const way = (from: Spot, to: Spot): string[] => {
    if (from.in === 'hands' && producers.has(from.of)) {
      const enter = wireKey('in', from.of)
      if (to.in === 'queue') return [enter]
      return to.in === 'hands' && !producers.has(to.of) ? [enter, wireKey('out', to.of)] : []
    }
    if (from.in === 'hands' && to.in === 'queue') return [wireKey('back', from.of)]
    if (from.in === 'hands' && to.in === 'dead') return [wireKey('dead', from.of)]
    if (from.in === 'queue' && to.in === 'hands' && !producers.has(to.of))
      return [wireKey('out', to.of)]
    return []
  }
  const routes = new Map<string, Route>()
  for (const [item, to] of now) {
    const from = before.get(item)
    if (!from) continue
    const [ahead, home] = [way(from, to), way(to, from)]
    if (ahead.length > 0) routes.set(item, { wires: ahead, reversed: false })
    else if (home.length > 0) routes.set(item, { wires: home, reversed: true })
  }
  return routes
}
