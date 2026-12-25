import { Meter as Base } from '@base-ui/react/meter'
import { type ComponentProps, type CSSProperties, memo, type ReactNode, useMemo } from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { halfRing } from './arc'
import './progress-ring.css'

export interface GaugeProps
  extends Omit<
    ComponentProps<typeof Base.Root>,
    'className' | 'style' | 'children' | 'getAriaValueText' | 'locale'
  > {
  className?: string | undefined
  style?: CSSProperties | undefined
  label: ReactNode
  /** Width in pixels. */
  size?: number | undefined
  /** Above this the reading is shown as strain. */
  warnAbove?: number | undefined
  /** Above this it is shown as failure. */
  failAbove?: number | undefined
  /** Its own colour while nothing is wrong: one of the theme, or any CSS colour. */
  color?: Tone | undefined
  warnLabel?: string | undefined
  failLabel?: string | undefined
  /** How the number is written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))

interface DotsProps {
  size: number
  /** Where the limits are along the arc. Above 1 there is none. */
  warn: number
  fail: number
}

/** Hundreds of dots that stay the same while the reading moves. */
const Dots = memo(function Dots({ size, warn, fail }: DotsProps) {
  const { width, height, dots, rim } = useMemo(() => halfRing(size), [size])
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
      {rim
        .filter(({ at }) => at > Math.min(warn, fail))
        .map(({ x, y, r, at }) => (
          <circle key={at} data-limit={at > fail ? 'fail' : 'warn'} cx={x} cy={y} r={r} />
        ))}
      {dots.map(({ x, y, r, at }) => (
        <circle
          key={`${x} ${y}`}
          className="dz-gauge-dot"
          cx={x}
          cy={y}
          r={r}
          style={{ '--dz-at': Math.round(at * 1000) / 1000 } as CSSProperties}
        />
      ))}
    </svg>
  )
})

/** A level on half a ring of dots, with its limits on the rim. */
export function Gauge({
  label,
  value,
  min = 0,
  max = 100,
  format,
  size = 200,
  warnAbove,
  failAbove,
  color = 'ink',
  warnLabel = 'High',
  failLabel = 'Too high',
  locale,
  className,
  style,
  ...rest
}: GaugeProps) {
  const language = useLocale(locale)
  const level =
    failAbove !== undefined && value > failAbove
      ? 'fail'
      : warnAbove !== undefined && value > warnAbove
        ? 'warn'
        : 'ok'
  const word = level === 'fail' ? failLabel : level === 'warn' ? warnLabel : undefined
  const paint = level === 'fail' ? 'hot' : level === 'warn' ? 'strain' : color
  const share = (n: number) => (max > min ? clamp((n - min) / (max - min)) : 0)
  const write = useMemo(
    () => new Intl.NumberFormat(language, format ?? { style: 'percent' }),
    [language, format],
  )
  const limit = (n: number | undefined) => (n === undefined ? 2 : share(n))

  return (
    <Base.Root
      {...rest}
      className={className ? `dz-gauge ${className}` : 'dz-gauge'}
      style={
        {
          '--dz-gauge-size': `${size}px`,
          '--dz-gauge-level': share(value),
          '--dz-gauge-color': cssColor(paint),
          ...style,
        } as CSSProperties
      }
      data-level={level}
      value={value}
      min={min}
      max={max}
      {...(format ? { format } : {})}
      locale={language}
      getAriaValueText={(formatted) => (word ? `${word}, ${formatted}` : formatted)}
    >
      <Base.Label className="dz-ring-label dz-gauge-label">{label}</Base.Label>
      <span className="dz-gauge-words" aria-hidden="true">
        <Base.Value className="dz-ring-number" />
        <span className="dz-gauge-word">{word}</span>
      </span>
      <Dots size={size} warn={limit(warnAbove)} fail={limit(failAbove)} />
      {/* The arc fills from the left on every page, so its ends stay where they are too. */}
      <span className="dz-gauge-ends" aria-hidden="true" dir="ltr">
        <span dir="auto">{write.format(format ? min : 0)}</span>
        <span dir="auto">{write.format(format ? max : 1)}</span>
      </span>
    </Base.Root>
  )
}
