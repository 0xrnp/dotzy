import type { ComponentPropsWithoutRef } from 'react'
import './status.css'

export interface BadgeProps extends ComponentPropsWithoutRef<'span'> {
  /** `strain` and `hot` mean trouble, never decoration. Say the trouble in the text too. */
  tone?: 'plain' | 'strong' | 'strain' | 'hot' | undefined
}

export function Badge({ tone = 'plain', className, ...rest }: BadgeProps) {
  return (
    <span {...rest} className={className ? `ww-badge ${className}` : 'ww-badge'} data-tone={tone} />
  )
}
