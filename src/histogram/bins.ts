import { numberTicks, valueAxis } from '../chart/scale'

export interface Bin {
  /** Its place in the row, so that a bar changes its height when there are other values. */
  key: string
  from: number
  /** Not in it, except for the largest value of all. */
  to: number
  count: number
  /** Share of all values that lie in it or before it, from 0 to 1. */
  upTo: number
  /** Holds everything that is larger, far out. */
  open: boolean
}

export interface HistogramModel {
  bins: readonly Bin[]
  count: number
  least: number
  most: number
  /** Every bin is one whole number. */
  whole: boolean
  percentiles: readonly { percent: number; value: number }[]
  y: { min: number; max: number; ticks: readonly number[] }
  /** From a value to a share of the width. What is far out lies in the last bin. */
  toX: (value: number) => number
}

const FEWEST = 5
const MOST = 48
/** More bars than this are thinner than a dot. */
const LIMIT = 200

/** Between the two closest values, as spreadsheets do it. */
export function percentile(sorted: ArrayLike<number>, percent: number): number {
  const at = ((sorted.length - 1) * Math.min(100, Math.max(0, percent))) / 100
  const low = sorted[Math.floor(at)] ?? 0
  const high = sorted[Math.ceil(at)] ?? low
  return low + (high - low) * (at - Math.floor(at))
}

export function readBins(
  values: readonly number[],
  percents: readonly number[],
  wanted: number | undefined,
): HistogramModel | null {
  const sorted = Float64Array.from(values.filter((value) => Number.isFinite(value))).sort()
  const count = sorted.length
  if (count === 0) return null
  const least = sorted[0] ?? 0
  const most = sorted[count - 1] ?? 0

  // One value a hundred times larger than the rest would press all others into a single bar.
  const reach = percentile(sorted, 99) - least
  const far = reach > 0 && most - least > 3 * reach
  const end = far ? least + 1.25 * reach : most

  // Freedman and Diaconis: narrower with more values, and wide tails do not change it.
  const middle = percentile(sorted, 75) - percentile(sorted, 25)
  const ideal = (2 * middle) / Math.cbrt(count)
  const asked = wanted && wanted >= 1 ? Math.min(LIMIT, wanted) : undefined
  const about =
    asked ?? (ideal > 0 ? Math.min(MOST, Math.max(FEWEST, (end - least) / ideal)) : FEWEST * 2)
  // From 0, because only the distance matters, and large numbers would lose their last digits.
  const ticks = numberTicks(0, end - least, about)
  const between = (ticks[1] ?? 0) - (ticks[0] ?? 0)
  const integers = sorted.every(Number.isInteger)
  const step = between > 0 ? (integers ? Math.max(1, between) : between) : end - least || 1
  const whole = integers && step === 1

  const start = Math.floor(least / step + 1e-9)
  const steps = Math.max(1, Math.floor(end / step + 1e-9) - start + 1)
  // A round step says how many decimals an edge has. Any other keeps twelve digits.
  const digits = Math.min(100, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
  const edge = (i: number) => {
    const at = (start + i) * step
    return Number(between > 0 ? at.toFixed(digits) : at.toPrecision(12))
  }
  const counts = Array.from({ length: steps }, () => 0)
  // The largest value may stand exactly on the edge, and does not get a bar of its own for that.
  const last = !whole && !far && steps > 1 && most === edge(steps - 1) ? steps - 1 : steps
  let beyond = 0
  for (const value of sorted) {
    const at = Math.floor(value / step + 1e-9) - start
    if (at >= last && far) beyond++
    else {
      const i = Math.min(last - 1, at)
      counts[i] = (counts[i] ?? 0) + 1
    }
  }

  let seen = 0
  const bins = counts.slice(0, last).map((n, i): Bin => {
    seen += n
    const upTo = seen / count
    return { key: `bar ${i}`, from: edge(i), to: edge(i + 1), count: n, upTo, open: false }
  })
  if (beyond > 0) {
    bins.push({ key: 'over', from: edge(last), to: most, count: beyond, upTo: 1, open: true })
  }

  const regular = beyond > 0 ? bins.length - 1 : bins.length
  const y = valueAxis(0, Math.max(...bins.map((bin) => bin.count)), 4)
  return {
    bins,
    count,
    least,
    most,
    whole,
    percentiles: [...new Set(percents)]
      .filter(Number.isFinite)
      .map((percent) => ({ percent, value: percentile(sorted, percent) })),
    y,
    toX: (value) => {
      const at = (value - edge(0)) / step + (whole ? 0.5 : 0)
      return Math.min(at, at > regular ? regular + 0.5 : regular) / bins.length
    },
  }
}
