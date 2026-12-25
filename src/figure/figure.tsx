import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { Button } from '../button'
import { Dialog } from '../dialog'
import { useLive } from '../look/use-live'
import './figure.css'

export interface FigureProps
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'className' | 'children'> {
  className?: string | undefined
  /** Shown under the picture. */
  caption: ReactNode
  /** Counted by itself if left out. Give it when the text refers to the figure by number. */
  number?: number | undefined
  /** `wide` also takes the margin, `full` the whole article. */
  width?: 'column' | 'wide' | 'full' | undefined
  /**
   * Adds a button that shows the content large in a dialog. For pictures and drawings: the
   * content is drawn a second time, so what it remembers is not carried over.
   */
  zoom?: boolean | undefined
  children?: ReactNode
  label?: string | undefined
  zoomLabel?: string | undefined
  closeLabel?: string | undefined
}

export function Figure({
  className,
  caption,
  number,
  width = 'column',
  zoom = false,
  children,
  label = 'Figure',
  zoomLabel = 'Enlarge',
  closeLabel,
  style,
  ...rest
}: FigureProps) {
  const live = useLive()
  const name = number === undefined ? label : `${label} ${number}`
  return (
    <figure
      {...rest}
      className={className ? `dz-fig ${className}` : 'dz-fig'}
      data-width={width}
      style={
        number === undefined
          ? style
          : ({ counterSet: `dz-figure ${number}`, ...style } as CSSProperties)
      }
      data-numbered={number !== undefined || undefined}
    >
      <div className="dz-fig-content">{children}</div>
      <figcaption>
        <span className="dz-fig-name" data-counted={number === undefined || undefined}>
          {name}
        </span>
        {'. '}
        {caption}
      </figcaption>
      {zoom && live ? (
        <Dialog
          className="dz-fig-zoom"
          title={name}
          closeLabel={closeLabel}
          trigger={
            <Button variant="quiet" size="small" aria-label={`${zoomLabel}: ${name}`}>
              {zoomLabel}
            </Button>
          }
        >
          <div className="dz-fig-large">{children}</div>
          <p>{caption}</p>
        </Dialog>
      ) : null}
    </figure>
  )
}
