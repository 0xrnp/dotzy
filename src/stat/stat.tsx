import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { RollingNumber, type RollingNumberProps } from './rolling-number'
import './stat.css'

export interface StatProps extends ComponentPropsWithoutRef<'dl'> {
  label: ReactNode
  value: number
  /** How the number is written, as in `Intl.NumberFormat`. */
  format?: RollingNumberProps['format']
  locale?: RollingNumberProps['locale']
  /** How it moved, in words, such as "up 4% this week". */
  change?: ReactNode
}

export function Stat({
  label,
  value,
  format,
  locale,
  change,
  children,
  className,
  ...rest
}: StatProps) {
  return (
    <dl {...rest} className={className ? `dz-stat ${className}` : 'dz-stat'}>
      <dt className="dz-stat-label">{label}</dt>
      <dd>
        <RollingNumber className="dz-stat-value" value={value} format={format} locale={locale} />
      </dd>
      {change ? <dd className="dz-stat-change">{change}</dd> : null}
      {children ? <dd>{children}</dd> : null}
    </dl>
  )
}
