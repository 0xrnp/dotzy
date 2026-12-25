export interface ArcDot {
  x: number
  y: number
  r: number
  /** How far along the arc, from 0 at the left foot to 1 at the right. */
  at: number
}

export interface Arc {
  width: number
  height: number
  dots: readonly ArcDot[]
  /** A finer row outside, for the limits. */
  rim: readonly ArcDot[]
  /** Dots along the arc. */
  count: number
}

/** Pixels from one dot to the next at the middle row, and from row to row. */
const GAP = 6
const ROWS = 4
/** Room for the rim. */
const RIM = 6

const round = (n: number) => Math.round(n * 100) / 100

/** Half a ring of dots, as wide as `width`. */
export function halfRing(width: number): Arc {
  const outer = width / 2 - RIM - GAP / 2
  const middle = width / 2
  const height = Math.ceil(width / 2 + GAP / 2)
  const count = Math.max(12, Math.round((Math.PI * (outer - (GAP * (ROWS - 1)) / 2)) / GAP))
  const row = (radius: number, r: number) =>
    Array.from({ length: count }, (_, i): ArcDot => {
      const at = i / (count - 1)
      const angle = Math.PI * (1 - at)
      return {
        x: round(middle + radius * Math.cos(angle)),
        y: round(width / 2 - radius * Math.sin(angle)),
        r: round(r),
        at,
      }
    })
  return {
    width,
    height,
    count,
    // Smaller further in, where they are closer together.
    dots: Array.from({ length: ROWS }, (_, i) => {
      const radius = outer - i * GAP
      return row(radius, Math.min(GAP, (Math.PI * radius) / count) * 0.42)
    }).flat(),
    rim: row(outer + GAP, 1),
  }
}
