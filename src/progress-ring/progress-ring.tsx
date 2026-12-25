import { Progress as Base } from '@base-ui/react/progress'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { Ring } from './ring'
import './progress-ring.css'

export interface ProgressRingProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    | 'className'
    | 'style'
    | 'children'
    | 'value'
    | 'min'
    | 'max'
    | 'format'
    | 'getAriaValueText'
    | 'locale'
  > {
  className?: string | undefined
  style?: CSSProperties | undefined
  label: ReactNode
  /** From 0 to 1. Leave out when the length is unknown. */
  value?: number | undefined
  /** Width of the ring in pixels. A small one has its words beside it, a large one inside. */
  size?: number | undefined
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

/** From this width on the words are inside. */
const ROOMY = 104

/** The wire of `Progress` in a ring, for a place that is as high as it is wide. */
export function ProgressRing({
  label,
  value,
  size = 128,
  signal,
  color,
  workingLabel = 'In progress',
  doneLabel = 'Done',
  failedLabel = 'Failed',
  strainedLabel = 'Slow',
  locale,
  className,
  style,
  ...rest
}: ProgressRingProps) {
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
  const inside = size >= ROOMY

  return (
    <Base.Root
      {...rest}
      className={className ? `dz-ring ${className}` : 'dz-ring'}
      style={{ '--dz-ring-size': `${size}px`, ...style } as CSSProperties}
      data-signal={shown}
      data-inside={inside || undefined}
      value={value ?? null}
      max={1}
      locale={useLocale(locale)}
      getAriaValueText={(formatted) => words(formatted || null)}
    >
      <Base.Label className="dz-ring-label">{label}</Base.Label>
      <span className="dz-ring-words" aria-hidden="true">
        <Base.Value>
          {(formatted, raw) => {
            const percent = raw === null ? null : formatted
            if (!inside) return words(percent)
            return (
              <>
                {percent ? <span className="dz-ring-number">{percent}</span> : null}
                {word || !percent ? <span>{word ?? workingLabel}</span> : null}
              </>
            )
          }}
        </Base.Value>
      </span>
      <Ring size={size} signal={shown} value={value} color={color} />
    </Base.Root>
  )
}
