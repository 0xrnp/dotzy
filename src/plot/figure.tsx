import type { ComponentPropsWithoutRef, CSSProperties, ReactNode, Ref } from 'react'
import { Turn, type TurnProps } from '../dot-morph/turn'
import { Wire } from '../wire'
import './plot.css'

const OFF = { sag: 14, gap: 12 } as const
const BUSY = { strands: 1, every: 60 } as const

export interface PlotFigureProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Id of the caption, which names the chart and what is inside it. */
  id: string
  label: ReactNode
  empty: boolean
  /** Room that is kept while there is nothing to show, in pixels. */
  height: number
  loading: boolean
  loadingText: string
  emptyText: ReactNode
  /** The button that stops what moves by itself, when something does. */
  turn?: TurnProps | null | undefined
  children: ReactNode
  ref?: Ref<HTMLElement> | undefined
}

/** What all charts have around them: a name, what stands there without data, and what is said while it loads. */
export function PlotFigure({
  id,
  label,
  empty,
  height,
  loading,
  loadingText,
  emptyText,
  turn,
  className,
  children,
  ...rest
}: PlotFigureProps) {
  return (
    <figure
      {...rest}
      className={className ? `dz-plot ${className}` : 'dz-plot'}
      aria-labelledby={id}
      aria-busy={loading || undefined}
    >
      <figcaption id={id} data-turn={turn ? '' : undefined}>
        {label}
      </figcaption>
      {turn ? <Turn {...turn} /> : null}
      {empty ? (
        <div
          className="dz-plot-empty"
          style={{ '--dz-plot-height': `${height}px` } as CSSProperties}
        >
          {loading ? (
            <Wire signal="busy" options={BUSY} />
          ) : (
            <>
              <Wire signal="open" options={OFF} />
              {emptyText}
            </>
          )}
        </div>
      ) : (
        children
      )}
      {/* A place of its own, so that nothing moves when it begins to load. */}
      <div className="dz-plot-busy">
        {loading && !empty ? <Wire signal="busy" options={BUSY} /> : null}
      </div>
      <span role="status" className="dz-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}

/** Holds the table that says the same as the picture. */
export const PlotData = ({ children }: { children: ReactNode }) => (
  <div className="dz-hidden dz-plot-data">{children}</div>
)
