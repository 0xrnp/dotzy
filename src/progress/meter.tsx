import { Meter as Base } from '@base-ui/react/meter'
import type { ComponentProps, ReactNode } from 'react'
import { useLocale } from '../look/locale'
import './progress.css'

export interface MeterProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    'className' | 'children' | 'getAriaValueText' | 'locale'
  > {
  className?: string | undefined
  label: ReactNode
  /** Above this the reading is shown as strain. */
  warnAbove?: number | undefined
  /** Above this it is shown as failure. */
  failAbove?: number | undefined
  warnLabel?: string | undefined
  failLabel?: string | undefined
  /** How the number is written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
}

export function Meter({
  label,
  value,
  warnAbove,
  failAbove,
  warnLabel = 'High',
  failLabel = 'Too high',
  locale,
  className,
  ...rest
}: MeterProps) {
  const level =
    failAbove !== undefined && value > failAbove
      ? 'fail'
      : warnAbove !== undefined && value > warnAbove
        ? 'warn'
        : 'ok'
  const word = level === 'fail' ? failLabel : level === 'warn' ? warnLabel : undefined
  const words = (formatted: string) => (word ? `${word}, ${formatted}` : formatted)

  return (
    <Base.Root
      {...rest}
      className={className ? `dz-meter ${className}` : 'dz-meter'}
      data-level={level}
      value={value}
      locale={useLocale(locale)}
      getAriaValueText={words}
    >
      <Base.Label className="dz-progress-label">{label}</Base.Label>
      <span className="dz-progress-value" aria-hidden="true">
        <Base.Value>{words}</Base.Value>
      </span>
      <Base.Track className="dz-meter-track">
        <Base.Indicator className="dz-meter-fill dz-fill" />
      </Base.Track>
    </Base.Root>
  )
}
