import type { CSSProperties } from 'react'

type Spot = readonly [x: number, y: number]

const ROWS = [3.5, 7.5, 11.5]
const SQUARE: readonly Spot[] = ROWS.flatMap((y) => ROWS.map((x): Spot => [x, y]))
/** One in the middle and six around it, all equally far apart. Its middle row has three as well. */
const ROUND: readonly Spot[] = [
  [7.5, 7.5],
  ...Array.from({ length: 6 }, (_, i): Spot => {
    const angle = (i * Math.PI) / 3
    return [7.5 + 4 * Math.cos(angle), 7.5 + 4 * Math.sin(angle)]
  }),
]

/**
 * What fills a box or a circle that is chosen. It shows itself by `data-checked` or
 * `data-indeterminate` on its parent: a drop grows in the middle, splits into the dots, and a ring
 * of dots leaves the outline.
 */
export function Dots({ round = false }: { round?: boolean }) {
  return (
    <svg className="dz-dots" viewBox="0 0 15 15" aria-hidden="true">
      {round ? (
        <circle className="dz-dots-ring" cx="7.5" cy="7.5" r="8.25" pathLength="10" />
      ) : (
        <rect
          className="dz-dots-ring"
          x="-0.75"
          y="-0.75"
          width="16.5"
          height="16.5"
          pathLength="12"
        />
      )}
      {(round ? ROUND : SQUARE).map(([x, y]) => (
        <circle
          key={`${x} ${y}`}
          cx={x}
          cy={y}
          r="1.15"
          data-middle={Math.abs(y - 7.5) < 0.1 || undefined}
          style={{ '--dz-from': `${7.5 - x}px ${7.5 - y}px` } as CSSProperties}
        />
      ))}
    </svg>
  )
}

/** A choice that is drawn only. A real one is a `Checkbox` or a `RadioGroup`. */
export const Mark = ({ chosen }: { chosen: boolean | 'some' }) => (
  <span
    className="dz-pick"
    data-round=""
    data-checked={chosen === true || undefined}
    data-indeterminate={chosen === 'some' || undefined}
  >
    <Dots round />
  </span>
)
