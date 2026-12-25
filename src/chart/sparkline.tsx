import { type ComponentPropsWithoutRef, useMemo, useRef } from 'react'
import { largest, type Point, smallest } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import type { PlotFrame } from './plot'
import { usePlot } from './use-plot'
import './chart.css'

export interface SparklineProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  /** Evenly spaced. `null` is missing and leaves a gap. */
  values: readonly (number | null | undefined)[]
  /** Says what the line shows, and best also what it means, such as "errors, rising since 10:00". */
  label: string
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** A line without axes, small enough for a table cell. */
export function Sparkline({
  values,
  label,
  signal = 'idle',
  color,
  className,
  ...rest
}: SparklineProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const valuesKey = values.map((v) => (Number.isFinite(v) ? v : '')).join()
  const frame = useMemo((): PlotFrame => {
    const numbers = valuesKey.split(',').map((v) => (v === '' ? null : Number(v)))
    const known = numbers.filter((v) => v !== null)
    const min = smallest(known)
    const span = largest(known) - min
    const last = numbers.length - 1
    const points = numbers.map((v, i): Point | null =>
      v === null ? null : [last > 0 ? i / last : 0.5, span > 0 ? 1 - (v - min) / span : 0.5],
    )
    const xs = numbers.map((_, i) => i)
    const style = { strands: 2, color } as const
    return { domain: null, lines: [{ id: 'values', xs, points, signal, style }] }
  }, [valuesKey, signal, color])
  usePlot(canvas, frame, { pad: 4, weight: 1.1 })
  return (
    <span
      {...rest}
      role="img"
      aria-label={label}
      className={className ? `dz-sparkline ${className}` : 'dz-sparkline'}
    >
      <canvas ref={canvas} />
    </span>
  )
}
