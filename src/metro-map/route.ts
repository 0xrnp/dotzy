import { isClosed, type MetroLine, readLines, signalsOf, type Track } from './read'

export interface MetroLeg {
  /** Id of the line, or null when no line leads from here to there. */
  line: string | null
  /** Ids of the stations on it, also those that the route did not name. */
  stations: readonly string[]
}

/** A leg, and which hops of the line it takes. Hop 0 leads from its first stop to the second. */
interface Taken extends MetroLeg {
  stations: string[]
  hops: number[]
}

/** One stop of one line. A ring has its first station twice. */
interface Stop {
  line: number
  at: number
  station: string
}

interface Reached {
  cost: number
  /** The stop before it, or -1 where the search began. */
  before: number
  /** The hop that led here, or -1 for a change. */
  hop: number
}

/** A closed stretch is worse than any number of changes, and a change is worse than more stations. */
const CLOSED = 1e6
const CHANGE = 1e3

/** The cheapest way from some stops to all others that can be reached. */
function search(
  stops: readonly Stop[],
  places: ReadonlyMap<string, readonly number[]>,
  tracks: readonly { signals: readonly boolean[]; first: number }[],
  begin: ReadonlyMap<number, number>,
): Map<number, Reached> {
  const reached = new Map<number, Reached>()
  const queue: number[] = []
  const reach = (to: number, cost: number, before: number, hop: number) => {
    if (cost >= (reached.get(to)?.cost ?? Number.POSITIVE_INFINITY)) return
    reached.set(to, { cost, before, hop })
    queue.push(to)
  }
  for (const [stop, cost] of begin) reach(stop, cost, -1, -1)
  for (let i = 0; i < queue.length; i++) {
    const now = queue[i] ?? 0
    const stop = stops[now]
    const cost = reached.get(now)?.cost ?? 0
    const track = stop && tracks[stop.line]
    if (!stop || !track) continue
    for (const hop of [stop.at, stop.at - 1]) {
      const closed = track.signals[hop]
      if (closed === undefined) continue
      reach(
        track.first + (hop === stop.at ? hop + 1 : hop),
        cost + 1 + (closed ? CLOSED : 0),
        now,
        hop,
      )
    }
    for (const other of places.get(stop.station) ?? [])
      if (other !== now)
        reach(other, cost + (stops[other]?.line === stop.line ? 0 : CHANGE), now, -1)
  }
  return reached
}

/** Finds the lines to take from station to station, with as few changes as there can be. */
export function rideTracks(all: readonly Track[], route: readonly string[]): Taken[] {
  const stops: Stop[] = []
  const places = new Map<string, number[]>()
  const tracks = all.map((track, line) => {
    const first = stops.length
    for (const [at, station] of track.stops.entries()) {
      places.set(station, [...(places.get(station) ?? []), stops.length])
      stops.push({ line, at, station })
    }
    return { first, signals: signalsOf(track).map(isClosed) }
  })
  const anywhere = (station: string) =>
    new Map((places.get(station) ?? []).map((stop) => [stop, 0]))

  const legs: Taken[] = []
  /** What was searched since the last gap, one search for each part of the route. */
  let parts: Map<number, Reached>[] = []
  let ends = new Map<number, number>()
  const finish = () => {
    let now = [...ends].sort((a, b) => a[1] - b[1])[0]?.[0] ?? -1
    const rides: { line: number; hop: number; from: string; to: string }[] = []
    for (const part of parts.reverse())
      for (let one = part.get(now); one && one.before >= 0; one = part.get(now)) {
        const [from, to] = [stops[one.before], stops[now]]
        if (from && to && one.hop >= 0)
          rides.push({ line: to.line, hop: one.hop, from: from.station, to: to.station })
        now = one.before
      }
    let line = -1
    for (const ride of rides.reverse()) {
      const leg = line === ride.line ? legs.at(-1) : undefined
      if (leg) {
        leg.stations.push(ride.to)
        leg.hops.push(ride.hop)
      } else
        legs.push({
          line: all[ride.line]?.line.id ?? null,
          stations: [ride.from, ride.to],
          hops: [ride.hop],
        })
      line = ride.line
    }
    parts = []
  }
  for (const [i, to] of route.slice(1).entries()) {
    const from = route[i] ?? to
    if (from === to) continue
    if (parts.length === 0) ends = anywhere(from)
    const reached = search(stops, places, tracks, ends)
    const there = (places.get(to) ?? []).flatMap((stop) => {
      const found = reached.get(stop)
      return found ? [[stop, found.cost] as const] : []
    })
    if (there.length === 0) {
      finish()
      legs.push({ line: null, stations: [from, to], hops: [] })
      continue
    }
    parts.push(reached)
    ends = new Map(there)
  }
  finish()
  return legs
}

/**
 * The lines to take through a list of stations, with as few changes as there can be, and around what
 * is closed when there is another way. Stations between two that are named are filled in.
 */
export function metroRoute(route: readonly string[], lines: readonly MetroLine[]): MetroLeg[] {
  const { tracks } = readLines(lines, () => true)
  return rideTracks(tracks, route).map(({ line, stations }) => ({ line, stations }))
}
