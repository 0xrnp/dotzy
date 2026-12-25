export interface Row {
  /** How many, how large each is, and the space between two, in pixels. */
  count: number
  size: number
  gap: number
  /** Room beside the row, to its left and its right. */
  before: number
  after: number
}

export interface Swollen {
  /** For each one, from left to right: how large it is, and how far it has moved. */
  items: { scale: number; shift: number }[]
  /** How far the ends of the row have moved. */
  left: number
  right: number
}

/** On how many neighbours at each side the lens still has an effect. */
const REACH = 2.6

/**
 * The row under a lens that stands at `x`, measured from the left end of the row at rest. What is
 * under the pointer stays there. A row that finds no room gets smaller away from the lens instead.
 */
export function swell(row: Row, x: number, most: number, amount: number): Swollen {
  const { count, size, gap, before, after } = row
  const pitch = size + gap
  const width = count * pitch - gap
  const at = Math.min(width, Math.max(0, x))
  const scales = Array.from({ length: count }, (_, i) => {
    const away = Math.abs(i * pitch + size / 2 - at) / (pitch * REACH)
    const near = away < 1 ? (1 + Math.cos(Math.PI * away)) / 2 : 0
    return 1 + (most - 1) * near * amount
  })
  const wanted = scales.reduce((sum, scale) => sum + scale * size, (count - 1) * gap)
  const fit = Math.min(1, (before + width + after) / wanted)

  /** Where a place of the row at rest is now, measured from the new left end. */
  let run = 0
  let under = 0
  const starts = scales.map((scale, i) => {
    const start = run
    const inside = Math.min(size, Math.max(0, at - i * pitch))
    const beyond = Math.min(gap, Math.max(0, at - i * pitch - size))
    under += (inside * scale + (i < count - 1 ? beyond : 0)) * fit
    run += (scale * size + gap) * fit
    return start
  })
  const total = wanted * fit
  const left = Math.min(width + after - total, Math.max(-before, at - under))
  return {
    items: scales.map((scale, i) => ({
      scale: scale * fit,
      shift: left + (starts[i] ?? 0) + (scale * fit * size) / 2 - (i * pitch + size / 2),
    })),
    left,
    right: left + total - width,
  }
}
