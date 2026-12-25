import type { Route } from '../queue-view/spots'

/** Where a function can be. */
export const AREAS = ['stack', 'microtasks', 'tasks', 'waiting'] as const
export type Area = (typeof AREAS)[number]

/** The only ways between two areas. Each has a wire. */
export const WAYS = [
  { key: 'run microtask', from: 'microtasks', to: 'stack' },
  { key: 'run task', from: 'tasks', to: 'stack' },
  { key: 'add microtask', from: 'stack', to: 'microtasks' },
  { key: 'hand over', from: 'stack', to: 'waiting' },
  { key: 'add task', from: 'waiting', to: 'tasks' },
] as const satisfies readonly { key: string; from: Area; to: Area }[]
export type Way = (typeof WAYS)[number]['key']

/** Which wire each function ran along between two steps. */
export function routesOf(
  before: ReadonlyMap<string, Area>,
  now: ReadonlyMap<string, Area>,
): Map<string, Route> {
  const routes = new Map<string, Route>()
  for (const [name, to] of now) {
    const from = before.get(name)
    if (from === to) continue
    // What is new was made by the code that runs, or it comes from outside. A call is only a call.
    const way = WAYS.find((one) => one.to === to && (from ? one.from === from : to !== 'stack'))
    const home = WAYS.find((one) => one.from === to && one.to === from)
    if (way) routes.set(name, { wires: [way.key], from: from ? undefined : way.from })
    else if (home) routes.set(name, { wires: [home.key], reversed: true })
  }
  return routes
}
