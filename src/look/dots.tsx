import type { CSSProperties } from 'react'

type Spot = readonly [x: number, y: number]

const ROWS = [3.5, 7.5, 11.5]
const SQUARE: readonly Spot[] = ROWS.flatMap((y) => ROWS.map((x): Spot => [x, y]))
/** One in the middle and six around it, all equally far apart. */
const ROUND: readonly Spot[] = [
  [7.5, 7.5],
  ...Array.from({ length: 6 }, (_, i): Spot => {
    const angle = ((2 * i + 1) * Math.PI) / 6
    return [7.5 + 4 * Math.cos(angle), 7.5 + 4 * Math.sin(angle)]
  }),
]

/**
 * What fills a box or a circle that is chosen. It shows itself by `data-checked` or
 * `data-indeterminate` on its parent, one dot after another. A look without dots draws a tick.
 */
export function Dots({ round = false }: { round?: boolean }) {
  return (
    <svg className="ww-dots" viewBox="0 0 15 15" aria-hidden="true">
      {(round ? ROUND : SQUARE).map(([x, y]) => (
        <circle
          key={`${x} ${y}`}
          cx={x}
          cy={y}
          r="1.15"
          data-middle={y === 7.5 || undefined}
          style={{ '--ww-at': ((x + y - 7) / 16).toFixed(2) } as CSSProperties}
        />
      ))}
      {round ? (
        <circle className="ww-dots-plain" cx="7.5" cy="7.5" r="3.75" />
      ) : (
        <>
          <path className="ww-dots-plain" d="m3.25 7.75 3 3 5.5-6.5" />
          <path className="ww-dots-plain" data-dash="" d="M4 7.5h7" />
        </>
      )}
    </svg>
  )
}
