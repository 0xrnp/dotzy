import { Collapsible } from '@base-ui/react/collapsible'
import type { ComponentPropsWithoutRef, ReactNode, Ref } from 'react'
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
  trigger?: Ref<HTMLButtonElement> | undefined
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
  trigger,
  after,
  children,
  className,
  ...rest
}: FoldProps) {
  const opens = children !== undefined && children !== null
  return (
    <Collapsible.Root
      {...rest}
      className={className ? `dw-fold ${className}` : 'dw-fold'}
      open={opens && open}
      onOpenChange={(next) => onOpenChange(next)}
    >
      <div className="dw-fold-line">
        {opens ? (
          <Collapsible.Trigger ref={trigger} className="dw-fold-title dw-fold-trigger">
            <span className="dw-fold-words">{title}</span>
            <span className="dw-fold-mark" aria-hidden="true" />
          </Collapsible.Trigger>
        ) : (
          <div className="dw-fold-title">
            <span className="dw-fold-words">{title}</span>
          </div>
        )}
        <Wire className="dw-fold-wire" signal={signal} color={color} options={WIRE} />
        {time === undefined || time === null ? null : <span className="dw-fold-time">{time}</span>}
      </div>
      {opens ? (
        <Collapsible.Panel className="dw-fold-panel" hiddenUntilFound>
          <div className="dw-fold-content">{children}</div>
        </Collapsible.Panel>
      ) : null}
      {after}
    </Collapsible.Root>
  )
}
