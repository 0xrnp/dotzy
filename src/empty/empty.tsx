import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Wire } from '../wire'
import './empty.css'

export interface EmptyProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  title: ReactNode
  /** Usually a Button or a link. */
  action?: ReactNode
  /** Joins the broken wire. */
  connected?: boolean | undefined
  /** Announced when the wire joins. */
  connectedLabel?: string | undefined
  /** Level of the title's heading. Use 1 on an error page. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined
}

const WIRE = { taper: false, swell: 0.6, sag: 14, gap: 12, every: 70 } as const

export function Empty({
  title,
  children,
  action,
  connected = false,
  connectedLabel = 'Connected',
  headingLevel = 3,
  className,
  ...rest
}: EmptyProps) {
  const Heading = `h${headingLevel}` as const
  return (
    <div {...rest} className={className ? `ww-empty ${className}` : 'ww-empty'}>
      <Wire className="ww-empty-wire" signal={connected ? 'done' : 'open'} options={WIRE} />
      <Heading className="ww-empty-title">{title}</Heading>
      {children ? <div className="ww-empty-body">{children}</div> : null}
      {action ? <div className="ww-empty-action">{action}</div> : null}
      <span role="status" className="ww-hidden">
        {connected ? connectedLabel : null}
      </span>
    </div>
  )
}
