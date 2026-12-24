import { Progress as Base } from '@base-ui/react/progress'
import type { ComponentProps, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import { Wire } from '../wire'
import './progress.css'

export interface ProgressProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    'className' | 'children' | 'value' | 'min' | 'max' | 'format' | 'getAriaValueText'
  > {
  className?: string | undefined
  label: ReactNode
  /** From 0 to 1. Leave out when the length is unknown. */
  value?: number | undefined
  /** `failed`, `down` or `strained` when the work is in trouble. */
  signal?: Signal | undefined
  workingLabel?: string | undefined
  doneLabel?: string | undefined
  failedLabel?: string | undefined
  strainedLabel?: string | undefined
}

const WIRE = { taper: false, swell: 0.6, sag: 6, gap: 7, every: 60 } as const

export function Progress({
  label,
  value,
  signal,
  workingLabel = 'In progress',
  doneLabel = 'Done',
  failedLabel = 'Failed',
  strainedLabel = 'Slow',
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
      className={className ? `ww-progress ${className}` : 'ww-progress'}
      data-signal={shown}
      value={value ?? null}
      max={1}
      getAriaValueText={(formatted) => words(formatted || null)}
    >
      <Base.Label className="ww-progress-label">{label}</Base.Label>
      <span className="ww-progress-value" aria-hidden="true">
        <Base.Value>{(formatted, raw) => words(raw === null ? null : formatted)}</Base.Value>
      </span>
      <Base.Track className="ww-progress-track">
        <Wire signal={shown} value={value} options={WIRE} />
      </Base.Track>
    </Base.Root>
  )
}
