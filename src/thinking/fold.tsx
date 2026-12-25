import { Collapsible } from '@base-ui/react/collapsible'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { Wire } from '../wire'
import './fold.css'

export interface FoldProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  /** What the line says. It is the name of the button too. */
  title: ReactNode
  /** Stands at the end of the line, outside the button, because it may change every second. */
  time?: ReactNode
  signal: Signal
  color?: Tone | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Stands below the line, open or not. */
  after?: ReactNode
  /** Without any, the line has nothing to open. */
  children?: ReactNode
}

const WIRE = { taper: false, swell: 0.5, sag: 4, gap: 6, every: 60 } as const

/** A line about some work, with a wire that shows how it goes. It opens to what is behind it. */
export function Fold({
  title,
  time,
  signal,
  color,
  open,
  onOpenChange,
  after,
  children,
  className,
  ...rest
}: FoldProps) {
  const opens = children !== undefined && children !== null
  return (
    <Collapsible.Root
      {...rest}
      className={className ? `dz-fold ${className}` : 'dz-fold'}
      open={opens && open}
      onOpenChange={(next) => onOpenChange(next)}
    >
      <div className="dz-fold-line">
        {opens ? (
          <Collapsible.Trigger className="dz-fold-title dz-fold-trigger">
            <span className="dz-fold-words">{title}</span>
            <span className="dz-fold-mark" aria-hidden="true" />
          </Collapsible.Trigger>
        ) : (
          <div className="dz-fold-title">
            <span className="dz-fold-words">{title}</span>
          </div>
        )}
        <Wire className="dz-fold-wire" signal={signal} color={color} options={WIRE} />
        {time === undefined || time === null ? null : <span className="dz-fold-time">{time}</span>}
      </div>
      {opens ? (
        <Collapsible.Panel className="dz-fold-panel" hiddenUntilFound>
          <div className="dz-fold-content">{children}</div>
        </Collapsible.Panel>
      ) : null}
      {after}
    </Collapsible.Root>
  )
}
