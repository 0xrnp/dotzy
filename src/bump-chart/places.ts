import { type ChartModel, readChart } from '../chart/model'
import type { ChartX } from '../chart/scale'
import type { Tone } from '../engine/wire'
import { numberOf, uniqueKeys } from '../plot/read'

interface BumpChartNamed {
  /** Its name. */
  label: string
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** A thing whose places are worked out, against all others that have a value at the same moment. */
export interface BumpChartValues extends BumpChartNamed {
  /** One for each moment. What is not a finite number is missing. */
  values: readonly (number | null | undefined)[]
}

/** A thing whose places are known already. */
export interface BumpChartPlaces extends BumpChartNamed {
  /** One for each moment, from 1. What is not a whole number is missing. */
  places: readonly (number | null | undefined)[]
}

export type BumpChartRow = BumpChartValues | BumpChartPlaces

export interface Spot {
  /** `null` when it is missing. */
  place: number | null
  /** Another one has the same place. */
  shared: boolean
  /** Where it stands: no two stand in the same slot. `null` when it is missing or below the last. */
  slot: number | null
  value: number | null
}

export interface BumpLine {
  key: string
  label: string
  /** Its place in the list of rows. */
  row: number
  color: Tone | undefined
  /** One for each moment that is drawn. */
  spots: readonly Spot[]
}

export interface BumpModel {
  /** Those that are drawn at least once, by their last place. */
  lines: readonly BumpLine[]
  /** The words along the bottom. */
  names: ChartModel
  /** The first and the last slot that is drawn. */
  first: number
  last: number
  /** Things that are always below the last place that is drawn. */
  below: number
  /** Moments that are left out, at the start. */
  earlier: number
  empty: boolean
}

/** Moments that are drawn at most. */
export const MOST = 200
/** From one moment to the next, in pixels, at the least. */
const CLOSEST = 12
/** Places that are drawn when there are more things than this. */
const DEEP = 40

export const momentsFor = (width: number) =>
  Math.min(MOST, Math.max(2, Math.floor(width / CLOSEST) + 1))

const isPlace = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0

/** The last moments, in order of time where they are times or numbers. */
function readMoments(moments: readonly ChartX[], most: number, locale: string | undefined) {
  const given = moments.map((at, i) => ({ at, i }))
  const all = readChart(given, 'at', [{ key: 'i', label: '' }], [], 'bar', locale)
  const count = Math.min(all.values.length, most)
  const some = <T>(list: readonly T[]) => list.slice(list.length - count)
  return {
    earlier: all.values.length - count,
    /** Where the numbers of each one are in the rows. */
    order: some(all.columns[0]?.numbers ?? []).map((i) => i ?? -1),
    names: {
      ...all,
      values: some(all.values),
      xs: some(all.xs),
      keys: some(all.keys),
      places: Array.from({ length: count }, (_, i) => (count > 1 ? i / (count - 1) : 0.5)),
    },
  }
}

/**
 * Equal values have the same place, and the next one is left out: 1, 2, 2, 4. They stand under each
 * other in the order that they had before, so that their lines do not cross for nothing.
 */
export function readPlaces(
  moments: readonly ChartX[],
  rows: readonly BumpChartRow[],
  options: {
    leastFirst: boolean
    top: number | undefined
    most: number
    locale: string | undefined
  },
): BumpModel {
  const { leastFirst, top, most, locale } = options
  const { order, names, earlier } = readMoments(moments, most, locale)
  const keys = uniqueKeys(rows.map(({ label }) => String(label)))
  const spots = rows.map(() => [] as Spot[])
  let first = Number.POSITIVE_INFINITY

  for (const [m, at] of order.entries()) {
    const values = rows.map((row) => ('values' in row ? numberOf(row.values[at]) : null))
    const ranked = values
      .flatMap((value, row) => (value === null ? [] : [{ row, value }]))
      .sort((a, b) => (leastFirst ? a.value - b.value : b.value - a.value))
    const places = rows.map((row) => {
      const place = 'places' in row ? row.places[at] : null
      return isPlace(place) ? place : null
    })
    let place = 0
    for (const [i, { row, value }] of ranked.entries()) {
      if (value !== ranked[i - 1]?.value) place = i + 1
      places[row] = place
    }
    const times = new Map<number, number>()
    for (const one of places) if (one !== null) times.set(one, (times.get(one) ?? 0) + 1)
    const before = (row: number) => spots[row]?.[m - 1]?.slot ?? Number.MAX_SAFE_INTEGER
    const standing = places
      .flatMap((one, row) => (one === null ? [] : [{ row, place: one }]))
      .sort((a, b) => a.place - b.place || before(a.row) - before(b.row) || a.row - b.row)
    const slots = new Map<number, number>()
    let slot = 0
    for (const one of standing) {
      slot = Math.max(one.place, slot + 1)
      slots.set(one.row, slot)
      first = Math.min(first, slot)
    }
    rows.forEach((_, row) => {
      const one = places[row] ?? null
      spots[row]?.push({
        place: one,
        shared: one !== null && (times.get(one) ?? 0) > 1,
        slot: slots.get(row) ?? null,
        value: values[row] ?? null,
      })
    })
  }

  // A part of a long list may begin at any place, so the first one that is there counts.
  const asked = top !== undefined && top >= 1 ? Math.floor(top) : undefined
  const limit = asked ?? (rows.length > DEEP ? first + DEEP - 1 : Number.POSITIVE_INFINITY)
  let last = 0
  let below = 0
  const lines = rows.flatMap(({ label, color }, row): BumpLine[] => {
    const all = spots[row] ?? []
    const seen = all.map((spot) =>
      spot.slot !== null && spot.slot > limit ? { ...spot, slot: null } : spot,
    )
    const deepest = seen.reduce((so, { slot }) => Math.max(so, slot ?? 0), 0)
    if (deepest === 0) {
      if (all.some(({ slot }) => slot !== null)) below++
      return []
    }
    last = Math.max(last, deepest)
    return [{ key: keys[row] ?? String(row), label: String(label), row, color, spots: seen }]
  })
  /** The moment at which it was last seen, and where. The latest and highest are first. */
  const end = ({ spots: all }: BumpLine) => {
    const at = all.findLastIndex(({ slot }) => slot !== null)
    return { at, slot: all[at]?.slot ?? 0 }
  }
  const ends = new Map(lines.map((line) => [line, end(line)]))
  lines.sort((a, b) => {
    const [x, y] = [ends.get(a), ends.get(b)]
    return (y?.at ?? 0) - (x?.at ?? 0) || (x?.slot ?? 0) - (y?.slot ?? 0)
  })
  return {
    lines,
    names,
    first: lines.length > 0 ? first : 1,
    last: Math.max(1, last),
    below,
    earlier,
    empty: lines.length === 0,
  }
}

/** Up to here, every line has a look of its own. */
const FEW = 12
/** Of more, so many stand out. */
const LEADERS = 5

/**
 * The number of the look of each line, and `null` for a quiet one. Among many, only those stand out
 * that have a colour of their own, or else those that lead at the end.
 */
export function looksOf(lines: readonly BumpLine[]): (number | null)[] {
  if (lines.length <= FEW) return lines.map(({ row }) => row)
  const chosen = lines.some(({ color }) => color !== undefined)
  return lines.map(({ color }, i) => ((chosen ? color !== undefined : i < LEADERS) ? i : null))
}
