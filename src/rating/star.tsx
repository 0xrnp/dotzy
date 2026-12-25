import type { CSSProperties } from 'react'

type Spot = readonly [x: number, y: number]

const TIP = 13
const VALLEY = 5.6
const at = (radius: number, degrees: number): Spot => [
  radius * Math.cos((degrees * Math.PI) / 180),
  radius * Math.sin((degrees * Math.PI) / 180),
]
const between = ([a, b]: Spot, [c, d]: Spot): Spot => [(a + c) / 2, (b + d) / 2]
/** Rounded, so that a server and a browser write the same. */
const round = (n: number) => Math.round(n * 100) / 100

/** Its middle, five tips, the five corners between them, and one dot on the way to each. */
const SPOTS: readonly Spot[] = [
  [0, 0] as const,
  ...Array.from({ length: 5 }, (_, i) => {
    const tip = at(TIP, i * 72 - 90)
    const before = at(VALLEY, i * 72 - 126)
    const after = at(VALLEY, i * 72 - 54)
    return [tip, after, between(tip, before), between(tip, after)]
  }).flat(),
].map(([x, y]) => [round(x), round(y)])

/** How much of a star is lit. */
export type Lit = 0 | 0.5 | 1

/** A star made of dots. `order` is its place in the row: a change runs along it. */
export const Star = ({ lit, order }: { lit: Lit; order: number }) => (
  <svg
    className="dw-rating-star"
    viewBox="-15 -15 30 30"
    aria-hidden="true"
    data-lit={lit}
    style={{ '--dw-order': order } as CSSProperties}
  >
    {SPOTS.map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.5" data-lit={lit === 1 || (lit > 0 && x <= 0)} />
    ))}
  </svg>
)
