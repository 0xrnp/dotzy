import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { Wire } from '../wire'
import './status.css'

export interface StatusProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  signal: Signal
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** The state in words. The wire is hidden from assistive technology, so this is required. */
  children: ReactNode
}

const WIRE = { taper: false, swell: 0.5, sag: 4, gap: 4, every: 24 } as const

export function Status({ signal, color, children, className, ...rest }: StatusProps) {
  return (
    <span {...rest} className={className ? `dz-status ${className}` : 'dz-status'}>
      <Wire className="dz-status-wire" signal={signal} color={color} options={WIRE} />
      {children}
    </span>
  )
}
