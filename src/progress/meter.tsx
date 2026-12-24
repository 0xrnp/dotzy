import { Meter as Base } from '@base-ui/react/meter'
import type { ComponentProps, ReactNode } from 'react'
import './progress.css'

export interface MeterProps
  extends Omit<ComponentProps<typeof Base.Root>, 'className' | 'children' | 'getAriaValueText'> {
  className?: string | undefined
  label: ReactNode
  /** Above this the reading is shown as strain. */
  warnAbove?: number | undefined
  /** Above this it is shown as failure. */
  failAbove?: number | undefined
  warnLabel?: string | undefined
  failLabel?: string | undefined
}

export function Meter({
  label,
  value,
  warnAbove,
  failAbove,
  warnLabel = 'High',
  failLabel = 'Too high',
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
      className={className ? `ww-meter ${className}` : 'ww-meter'}
      data-level={level}
      value={value}
      getAriaValueText={words}
    >
      <Base.Label className="ww-progress-label">{label}</Base.Label>
      <span className="ww-progress-value" aria-hidden="true">
        <Base.Value>{words}</Base.Value>
      </span>
      <Base.Track className="ww-meter-track">
        <Base.Indicator className="ww-meter-fill ww-fill" />
      </Base.Track>
    </Base.Root>
  )
}
