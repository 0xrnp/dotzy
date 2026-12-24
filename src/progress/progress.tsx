import { Progress as Base } from '@base-ui/react/progress'
import type { ComponentProps, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import './progress.css'

export interface ProgressProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    'className' | 'children' | 'value' | 'min' | 'max' | 'format' | 'getAriaValueText' | 'locale'
  > {
  className?: string | undefined
  label: ReactNode
  /** From 0 to 1. Leave out when the length is unknown. */
  value?: number | undefined
  /** `failed`, `down` or `strained` when the work is in trouble. */
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  workingLabel?: string | undefined
  doneLabel?: string | undefined
  failedLabel?: string | undefined
  strainedLabel?: string | undefined
  /** How the number is written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
}

const WIRE = { taper: false, swell: 0.6, sag: 6, gap: 7, every: 60 } as const

export function Progress({
  label,
  value,
  signal,
  color,
  workingLabel = 'In progress',
  doneLabel = 'Done',
  failedLabel = 'Failed',
  strainedLabel = 'Slow',
  locale,
  className,
  ...rest
}: ProgressProps) {
  const shown = signal ?? (value !== undefined && value >= 1 ? 'done' : 'busy')
  const word =
    shown === 'failed' || shown === 'down'
      ? failedLabel
      : shown === 'strained'
        ? strainedLabel
        : shown === 'done'
          ? doneLabel
          : undefined
  const words = (percent: string | null) =>
    word ? (percent ? `${word}, ${percent}` : word) : (percent ?? workingLabel)

  return (
    <Base.Root
      {...rest}
      className={className ? `dw-progress ${className}` : 'dw-progress'}
      data-signal={shown}
      value={value ?? null}
      max={1}
      locale={useLocale(locale)}
      getAriaValueText={(formatted) => words(formatted || null)}
    >
      <Base.Label className="dw-progress-label">{label}</Base.Label>
      <span className="dw-progress-value" aria-hidden="true">
        <Base.Value>{(formatted, raw) => words(raw === null ? null : formatted)}</Base.Value>
      </span>
      <Base.Track className="dw-progress-track">
        <Wire signal={shown} value={value} color={color} options={WIRE} />
      </Base.Track>
    </Base.Root>
  )
}
