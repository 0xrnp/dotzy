import type { ChartSeries } from '../chart/model'
import { valueAxis } from '../chart/scale'
import type { Point } from '../engine/geometry'
import { field, numberOf, signalAt, textAt, uniqueKeys } from '../plot/read'

export interface RadarAxis {
  key: string
  label: string
  /** The value in the middle. 0, or the lowest value when that is less. */
  min?: number | undefined
  /**
   * The value at the edge. Without one on any axis, all of them share one scale. When some have
   * one, each of the others gets a scale from its own values.
   */
  max?: number | undefined
}

export interface RadarSeries extends ChartSeries {
  /** One for each axis, in the same order. What is not a number is missing, and leaves a gap. */
  values: readonly (number | null | undefined)[]
}

/**
 * Only the known fields, because a page may have others that nobody can write or compare. The
 * values of an axis that is none go with it.
 */
export function cleanRadar(
  axes: readonly RadarAxis[],
  series: readonly RadarSeries[],
): [RadarAxis[], RadarSeries[]] {
  const isRow = (row: unknown) => typeof row === 'object' && row !== null
  const kept = axes.flatMap((axis, i) => (isRow(axis) ? [{ axis, i }] : []))
  const nameOf = (row: unknown, i: number) => {
    const key = textAt(row, 'key') ?? String(i)
    return { key, label: textAt(row, 'label') ?? key }
  }
  return [
    kept.map(({ axis, i }) => ({
      ...nameOf(axis, i),
      min: numberOf(field(axis, 'min')) ?? undefined,
      max: numberOf(field(axis, 'max')) ?? undefined,
    })),
    series.flatMap((one, k): RadarSeries[] => {
      if (!isRow(one)) return []
      const values = field(one, 'values')
      const list: readonly unknown[] = Array.isArray(values) ? values : []
      return [
        {
          ...nameOf(one, k),
          signal: signalAt(one),
          color: textAt(one, 'color'),
          values: kept.map(({ i }) => numberOf(list[i])),
        },
      ]
    }),
  ]
}

export interface AxisModel {
  key: string
  label: string
  min: number
  max: number
}

export interface ShapeModel {
  key: string
  series: ChartSeries
  numbers: readonly (number | null)[]
  /** How far from the middle, from 0 to 1. */
  far: readonly (number | null)[]
}

export interface RadarModel {
  axes: readonly AxisModel[]
  shapes: readonly ShapeModel[]
  /** All axes run from the same number to the same number. */
  shared: boolean
  empty: boolean
}

export function readRadar(
  axes: readonly RadarAxis[],
  series: readonly RadarSeries[],
  most: number | undefined,
): RadarModel {
  const lists = series.map(({ values }) => axes.map((_, i) => numberOf(values?.[i])))
  const axisKeys = uniqueKeys(axes.map(({ key }) => String(key)))
  // A shape says that one value is larger than another, so without other orders all are measured
  // alike: 1 is never further out than 5.
  const alike = axes.every(({ max }) => numberOf(max) === null)
  const scales = axes.map((axis, i): AxisModel => {
    const known = lists.flatMap((list) => (alike ? list.flatMap((n) => n ?? []) : (list[i] ?? [])))
    const low = Math.min(0, ...known)
    const top = valueAxis(low, Math.max(low, ...known), 4)
    const min = numberOf(axis.min) ?? top.min
    const max = numberOf(axis.max) ?? numberOf(most) ?? top.max
    // An axis that ends where it begins has no room for a value.
    return { key: axisKeys[i] ?? '', label: axis.label, min, max: max > min ? max : min + 1 }
  })
  const keys = uniqueKeys(series.map(({ key }) => String(key)))
  const [first] = scales
  return {
    axes: scales,
    shared: scales.every(({ min, max }) => min === first?.min && max === first.max),
    empty: !lists.some((list) => list.some((n) => n !== null)),
    shapes: series.map((one, k) => {
      const numbers = lists[k] ?? []
      return {
        key: keys[k] ?? '',
        series: { key: one.key, label: one.label, signal: one.signal, color: one.color },
        numbers,
        far: numbers.map((n, i) => {
          const { min = 0, max = 1 } = scales[i] ?? {}
          return n === null ? null : Math.min(1, Math.max(0, (n - min) / (max - min)))
        }),
      }
    }),
  }
}

/** A place on an axis, from -1 to 1 each way. The first axis goes straight up, the next clockwise. */
export function placeOn(axis: number, count: number, far = 1): Point {
  const angle = (axis / Math.max(1, count) - 0.25) * Math.PI * 2
  return [Math.cos(angle) * far, Math.sin(angle) * far]
}

/** The axis closest to a direction from the middle. */
export function axisAt(x: number, y: number, count: number): number {
  const turn = Math.atan2(y, x) / (Math.PI * 2) + 1.25
  return Math.round((turn % 1) * count) % Math.max(1, count)
}

/** The lines of a shape: one that closes, or those between its missing values. */
export function outline(places: readonly (Point | null)[]): Point[][] {
  const gap = places.indexOf(null)
  if (gap < 0) {
    const [first] = places
    const all = places.flatMap((place) => (place ? [place] : []))
    return first ? [all.length > 2 ? [...all, first] : all] : []
  }
  const lines: Point[][] = []
  let line: Point[] = []
  // From a gap round to the same gap, so that a line over the first axis stays whole.
  for (let i = 1; i <= places.length; i++) {
    const place = places[(gap + i) % places.length]
    if (place) line.push(place)
    else if (line.length > 0) {
      lines.push(line)
      line = []
    }
  }
  return lines
}
