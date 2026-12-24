import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { Wire } from '../wire'
import './callout.css'

export interface CalloutProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  title: ReactNode
  signal?: Signal | undefined
  /** Usually a Button or a link. */
  action?: ReactNode
  /** Shows a dismiss button. Remove the callout here, and move focus if it had it. */
  onDismiss?: (() => void) | undefined
  dismissLabel?: string | undefined
  /** For a callout that appears after the page does. Failures interrupt, the rest wait. */
  announce?: boolean | undefined
  /** Read before the title, for people who cannot see the wire. */
  signalLabels?: Partial<Record<Signal, string>> | undefined
}

const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  live: 'Live',
  busy: 'In progress',
  done: 'Done',
  strained: 'Warning',
  failed: 'Failed',
  down: 'Failed',
  open: 'Not connected',
}
// Still, because nobody can read beside something that sways.
const WIRE = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 60, still: true } as const

export function Callout({
  title,
  children,
  signal = 'idle',
  action,
  onDismiss,
  dismissLabel = 'Dismiss',
  announce = false,
  signalLabels,
  className,
  ...rest
}: CalloutProps) {
  const spoken = { ...SIGNAL_LABELS, ...signalLabels }[signal]
  const failure = signal === 'failed' || signal === 'down'
  return (
    <div
      {...(announce ? { role: failure ? 'alert' : 'status' } : {})}
      {...rest}
      className={className ? `dw-callout ${className}` : 'dw-callout'}
      data-signal={signal}
    >
      <Wire className="dw-callout-wire" signal={signal} options={WIRE} />
      <div className="dw-callout-title">
        {spoken ? <span className="dw-hidden">{spoken}: </span> : null}
        {title}
      </div>
      {children ? <div className="dw-callout-body">{children}</div> : null}
      {action || onDismiss ? (
        <div className="dw-callout-actions">
          {action}
          {onDismiss ? (
            <Button variant="quiet" onClick={onDismiss}>
              {dismissLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
