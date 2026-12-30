import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'

export interface MetroStation {
  id: string
  label: string
  /** Its place on a coarse grid, in whole numbers. `y` counts downwards. */
  x: number
  y: number
}

export interface MetroStretch {
  /** Ids of its two ends, in any order. The stations between them belong to it. */
  from: string
  to: string
  signal: Signal
  /** What there is to know, such as "until Monday". */
  note?: string | undefined
}

export interface MetroLine {
  id: string
  label: string
  /** Ids of the stations in their order. A line that ends where it begins is a ring. */
  stations: readonly string[]
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** `live` when it runs, `strained` when it is slow, `failed` when it is closed. */
  signal?: Signal | undefined
  note?: string | undefined
  /** Parts of the line where it is not as on the rest of it. */
  stretches?: readonly MetroStretch[] | undefined
}

/** The stops of a line that are there, each with the next. */
export interface Track {
  line: MetroLine
  stops: readonly string[]
}

/** A place further away than this from the first one is a mistake, and would make a huge page. */
const FURTHEST = 500

/** Leaves out stops that are not there, and says so. */
export function readLines(lines: readonly MetroLine[], isKnown: (id: string) => boolean) {
  const problems: string[] = []
  const ids = new Set<string>()
  const tracks = lines.flatMap((line): Track[] => {
    if (ids.has(line.id)) {
      problems.push(`there is more than one line "${line.id}"`)
      return []
    }
    ids.add(line.id)
    const stops: string[] = []
    for (const id of line.stations) {
      if (!isKnown(id)) problems.push(`line "${line.id}" stops at "${id}", which is not there`)
      else if (stops.at(-1) !== id) stops.push(id)
    }
    for (const { from, to } of line.stretches ?? [])
      if (!stops.includes(from) || !stops.includes(to))
        problems.push(`line "${line.id}" has no stretch from "${from}" to "${to}"`)
    return [{ line, stops }]
  })
  return { tracks, problems }
}

/** Leaves out what cannot be drawn, and says why. */
export function readMap(stations: readonly MetroStation[], lines: readonly MetroLine[]) {
  const problems: string[] = []
  const known = new Map<string, MetroStation>()
  const places = new Map<string, string>()
  let corner: MetroStation | undefined
  for (const station of stations) {
    const { id } = station
    const [x, y] = [Math.round(station.x), Math.round(station.y)]
    if (known.has(id)) {
      problems.push(`there is more than one station "${id}"`)
      continue
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      problems.push(`station "${id}" has no place`)
      continue
    }
    corner ??= { ...station, x, y }
    if (Math.max(Math.abs(x - corner.x), Math.abs(y - corner.y)) > FURTHEST) {
      problems.push(`station "${id}" is too far away from the others`)
      continue
    }
    const other = places.get(`${x},${y}`)
    if (other !== undefined) {
      problems.push(`stations "${other}" and "${id}" have the same place`)
      continue
    }
    places.set(`${x},${y}`, id)
    known.set(id, { ...station, x, y })
  }

  const read = readLines(lines, (id) => known.has(id))
  problems.push(...read.problems)
  return { stations: [...known.values()], tracks: read.tracks, problems }
}

const isRing = (stops: readonly string[]) => stops.length > 2 && stops[0] === stops.at(-1)

/**
 * The hops from one stop of a line to another, each by its place in the line, on the shorter way.
 * Hop 0 leads from the first stop to the second. Null when the line does not stop at both.
 */
export function hopsBetween(
  stops: readonly string[],
  from: string,
  to: string,
): { hops: number[]; back: boolean } | null {
  let best: { hops: number[]; back: boolean } | null = null
  const count = stops.length - 1
  const take = (start: number, length: number, back: boolean) => {
    if (best && best.hops.length <= length) return
    const hops = Array.from({ length }, (_, i) => {
      const at = back ? start - 1 - i : start + i
      return ((at % count) + count) % count
    })
    best = { hops, back }
  }
  const places = (id: string) => stops.flatMap((stop, i) => (stop === id ? [i] : []))
  for (const a of places(from))
    for (const b of places(to)) {
      if (a === b) continue
      take(a, Math.abs(b - a), b < a)
      if (isRing(stops)) take(a, count - Math.abs(b - a), b > a)
    }
  return best
}

const CLOSED: readonly (Signal | undefined)[] = ['failed', 'down', 'open']
export const isClosed = (signal: Signal | undefined) => CLOSED.includes(signal)

/** The signal of every hop of a line. What is said of a stretch wins. */
export function signalsOf({ line, stops }: Track): Signal[] {
  const signals = stops.slice(1).map((): Signal => line.signal ?? 'idle')
  for (const { from, to, signal } of line.stretches ?? [])
    for (const hop of hopsBetween(stops, from, to)?.hops ?? []) signals[hop] = signal
  return signals
}
