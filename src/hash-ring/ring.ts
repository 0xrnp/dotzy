import { repeated } from '../picture/use-problems'
import { placeOf } from './hash'

export interface RingServer {
  id: string
  /** The id, when left out. */
  label?: string | undefined
  /**
   * Its place in degrees, clockwise from the top. The hash of its id decides when it is left out.
   * Give a list to place its virtual nodes as well.
   */
  at?: number | readonly number[] | undefined
}

export interface RingKey {
  id: string
  /** The id, when left out. */
  label?: string | undefined
  /** Its place in degrees, clockwise from the top. The hash of its id decides when it is left out. */
  at?: number | undefined
}

/** One place of a server on the ring. With virtual nodes it has several. */
export interface Spot {
  key: string
  server: string
  /** Degrees, clockwise from the top. */
  at: number
}

/** Places that one server can have. More could not be told apart. */
export const MOST_PLACES = 32

const isPlace = (at: unknown): at is number => Number.isFinite(at)
const onRing = (at: number) => ((at % 360) + 360) % 360

const firsts = <T extends { id: string }>(all: readonly T[]): T[] =>
  [...new Map(all.toReversed().map((one) => [one.id, one])).values()].toReversed()

export interface Ring {
  servers: readonly RingServer[]
  keys: readonly RingKey[]
}

/** The ring without what cannot work, and what is wrong with it in words for a developer. */
export function readRing({ servers, keys }: Ring): Ring & { problems: readonly string[] } {
  const all = [...servers, ...keys]
  const taken = new Set(servers.map(({ id }) => id))
  return {
    servers: firsts(servers),
    keys: firsts(keys.filter(({ id }) => !taken.has(id))),
    problems: [
      ...repeated(all.map(({ id }) => id)),
      ...all.flatMap(({ id, at }) =>
        at === undefined || [at].flat().every(isPlace) ? [] : [`\`at\` of "${id}" is not a number`],
      ),
    ],
  }
}

export const readCount = (count: number | undefined) =>
  Math.min(MOST_PLACES, Math.max(1, Math.floor(count ?? 1) || 1))

export const spotKey = (server: string, nth: number) => `${nth} ${server}`

/** The first `count` places of a server. A place never depends on how many there are. */
export function spotsOf({ id, at }: RingServer, count: number): Spot[] {
  const given = [at].flat()
  return Array.from({ length: count }, (_, nth) => {
    const place = given[nth]
    return {
      key: spotKey(id, nth),
      server: id,
      at: isPlace(place) ? onRing(place) : placeOf(nth === 0 ? id : `${id} ${nth + 1}`),
    }
  })
}

export const keyPlace = ({ id, at }: RingKey) => (isPlace(at) ? onRing(at) : placeOf(id))

/** Degrees from one place to another, always clockwise. */
export const clockwise = (from: number, to: number) => onRing(to - from)

/** The first place of a server from every key on, going clockwise. Nothing when no server is there. */
export function ownersOf({ servers, keys }: Ring, count: number): Map<string, Spot> {
  const spots = servers.flatMap((server) => spotsOf(server, count)).sort((a, b) => a.at - b.at)
  const owners = new Map<string, Spot>()
  for (const key of keys) {
    const at = keyPlace(key)
    const owner = spots.find((spot) => spot.at >= at) ?? spots[0]
    if (owner) owners.set(key.id, owner)
  }
  return owners
}

/** The server that each key had before, for those that now have another one. */
export function movedKeys(
  before: ReadonlyMap<string, Spot>,
  now: ReadonlyMap<string, Spot>,
): Map<string, string> {
  const moved = new Map<string, string>()
  for (const [key, { server }] of now) {
    const old = before.get(key)?.server
    if (old !== undefined && old !== server) moved.set(key, old)
  }
  return moved
}
