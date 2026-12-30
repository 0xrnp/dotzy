import { valueAxis } from '../chart/scale'
import { numberOf, uniqueKeys } from '../plot/read'

export interface WaterfallRow {
  /** Its name. */
  label: string
  /**
   * What it adds, or takes away when it is below zero. A `total` needs none, except in front of all
   * steps, where it is what they start from.
   */
  value?: number | null | undefined
  /** Shows the sum so far, from zero: a start, a sum in between, or an end. */
  total?: boolean | undefined
}

export type StepKind = 'up' | 'down' | 'same' | 'total' | 'missing'

export interface Step {
  key: string
  label: string
  kind: StepKind
  /** What it adds. Nothing for a total, and `null` when it is missing. */
  change: number | null
  /** What is there after it. */
  sum: number
  /** The two ends of its bar. */
  from: number
  to: number
}

export interface WaterfallModel {
  steps: readonly Step[]
  ticks: readonly number[]
  /** From a value to its place along the axis, from 0 to 1. */
  place: (value: number) => number
  empty: boolean
  /** How many rows are left out. */
  hidden: number
  /** Totals whose given value is not the sum of what is before them. */
  wrong: readonly { label: string; given: number; sum: number }[]
}

const TICKS = 4
/** Sums of decimals are off by less than this share of what was added. */
const CLOSE = 1e-9
/** What is left of 0.3 - 0.1 - 0.2 is less than this share of them, and is nothing. */
const NOTHING = 1e-14

export function readSteps(rows: readonly WaterfallRow[], most: number): WaterfallModel {
  const drawn = rows.slice(0, most)
  const keys = uniqueKeys(drawn.map(({ label }) => String(label)))
  const wrong: { label: string; given: number; sum: number }[] = []
  let sum = 0
  let started = false
  /** All that was added and taken away, which says how exact the sum can be. */
  let size = 0
  let low = 0
  let high = 0
  const steps = drawn.map((row, i): Step => {
    const label = String(row.label)
    const value = numberOf(row.value)
    const same = { key: keys[i] ?? String(i), label }
    if (value === null && !(row.total && started))
      return { ...same, kind: 'missing', change: null, sum, from: sum, to: sum }
    const before = sum
    if (!row.total) sum += value ?? 0
    else if (!started) sum = value ?? 0
    else if (value !== null && Math.abs(value - sum) > size * CLOSE)
      wrong.push({ label, given: value, sum })
    started = true
    size += Math.abs(value ?? 0)
    if (Math.abs(sum) <= size * NOTHING) sum = 0
    low = Math.min(low, sum)
    high = Math.max(high, sum)
    if (row.total) return { ...same, kind: 'total', change: null, sum, from: 0, to: sum }
    const change = value ?? 0
    const kind = change > 0 ? 'up' : change < 0 ? 'down' : 'same'
    return { ...same, kind, change, sum, from: before, to: sum }
  })
  const { min, max, ticks } = valueAxis(low, high, TICKS)
  return {
    steps,
    ticks,
    place: (value) => Math.min(1, Math.max(0, (value - min) / (max - min))),
    empty: !started,
    hidden: rows.length - drawn.length,
    wrong,
  }
}
