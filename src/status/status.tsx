import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import { Wire } from '../wire'
import './status.css'

export interface StatusProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  signal: Signal
  /** The state in words. The wire is hidden from assistive technology, so this is required. */
  children: ReactNode
}

const WIRE = { taper: false, swell: 0.5, sag: 4, gap: 4, every: 24 } as const

export function Status({ signal, children, className, ...rest }: StatusProps) {
  return (
    <span {...rest} className={className ? `dw-status ${className}` : 'dw-status'}>
      <Wire className="dw-status-wire" signal={signal} options={WIRE} />
      {children}
    </span>
  )
}
